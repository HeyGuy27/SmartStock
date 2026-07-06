import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import db from '../db/connection.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.post('/login', (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: 'Invalid email or password' });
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
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current and new password are required' });
  }
  if (newPassword.length < 8) {
    return res.status(400).json({ error: 'New password must be at least 8 characters' });
  }

  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  if (!user || !bcrypt.compareSync(currentPassword, user.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect' });
  }

  const newHash = bcrypt.hashSync(newPassword, 10);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, req.user.id);
  res.json({ success: true });
});

export default router;
