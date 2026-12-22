import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../db/connection.js';
import { requireAuth } from '../middleware/auth.js';
import { loginRateLimiter, loginKey } from '../middleware/security.js';
import { validateBodyObject, validateEmail, validateString, firstError } from '../lib/validate.js';

const router = Router();

router.post('/login', (req, res) => {
  const err = firstError(
    validateBodyObject(req.body),
    validateEmail(req.body?.email, 'email', { required: true }),
    validateString(req.body?.password, 'password', { required: true, maxLength: 200 })
  );
  if (err) return res.status(400).json({ error: err });
  const { email, password } = req.body;

  const key = loginKey(req, email);
  const { limited, retryAfterSeconds } = loginRateLimiter.check(key);
  if (limited) {
    res.setHeader('Retry-After', String(retryAfterSeconds));
    return res.status(429).json({ error: 'Too many failed login attempts. Please try again later.' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    loginRateLimiter.recordFailure(key);
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  loginRateLimiter.recordSuccess(key);

  if (!process.env.JWT_SECRET) {
    console.error('JWT_SECRET is not set — refusing to issue tokens. Set it in the environment (see .env.example).');
    return res.status(503).json({ error: 'Server is not configured for sign-in. Please contact the administrator.' });
  }
  const token = jwt.sign(
    { id: user.id, email: user.email, name: user.name, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
  );

  res.json({
    token,
    user: { id: user.id, email: user.email, name: user.name, role: user.role },
  });
});

router.get('/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id, email, name, role, avatar, notification_prefs FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({
    user: {
      ...user,
      notificationPrefs: user.notification_prefs ? JSON.parse(user.notification_prefs) : null,
    },
  });
});

router.patch('/me', requireAuth, (req, res) => {
  const err = firstError(
    validateBodyObject(req.body),
    validateString(req.body?.name, 'name', { maxLength: 100 }),
    validateEmail(req.body?.email),
    validateString(req.body?.avatar, 'avatar', { maxLength: 1_500_000 })
  );
  if (err) return res.status(400).json({ error: err });
  if (req.body.notificationPrefs !== undefined &&
      (typeof req.body.notificationPrefs !== 'object' || req.body.notificationPrefs === null || Array.isArray(req.body.notificationPrefs))) {
    return res.status(400).json({ error: 'notificationPrefs must be an object' });
  }
  const { name, email, avatar, notificationPrefs } = req.body;
  const current = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!current) return res.status(404).json({ error: 'User not found' });

  if (email && email !== current.email) {
    const clash = db.prepare('SELECT id FROM users WHERE email = ? AND id != ?').get(email, req.user.id);
    if (clash) return res.status(409).json({ error: 'Email already in use' });
  }

  db.prepare(`
    UPDATE users SET name = ?, email = ?, avatar = ?, notification_prefs = ?
    WHERE id = ?
  `).run(
    name ?? current.name,
    email ?? current.email,
    avatar !== undefined ? avatar : current.avatar,
    notificationPrefs !== undefined ? JSON.stringify(notificationPrefs) : current.notification_prefs,
    req.user.id
  );

  const updated = db.prepare('SELECT id, email, name, role, avatar, notification_prefs FROM users WHERE id = ?').get(req.user.id);
  res.json({
    user: {
      ...updated,
      notificationPrefs: updated.notification_prefs ? JSON.parse(updated.notification_prefs) : null,
    },
  });
});

router.post('/change-password', requireAuth, (req, res) => {
  const err = firstError(
    validateBodyObject(req.body),
    validateString(req.body?.currentPassword, 'currentPassword', { required: true, maxLength: 200 }),
    validateString(req.body?.newPassword, 'newPassword', { required: true, maxLength: 200, minLength: 8 })
  );
  if (err) return res.status(400).json({ error: err });
  const { currentPassword, newPassword } = req.body;

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !bcrypt.compareSync(currentPassword, user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }

  const newHash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, req.user.id);
  res.json({ success: true });
});

export default router;
