import { Router } from 'express';
import bcrypt from 'bcryptjs';
import db from '../db/connection.js';
import { validateBodyObject, validateEmail, validateString, firstError } from '../lib/validate.js';

const router = Router();
const ALLOWED_ROLES = ['admin', 'worker'];

// Every route in this file is admin-only (mounted with requireRole('admin') in server.js) — no
// worker-relevant reads exist here, unlike inventory.js/categories.js which mix worker-visible
// reads with admin-only writes and need per-route gating instead.

router.get('/', (req, res) => {
  const users = db.prepare('SELECT id, email, name, role, avatar FROM users ORDER BY name').all();
  res.json(users);
});

router.post('/', (req, res) => {
  const err = firstError(
    validateBodyObject(req.body),
    validateString(req.body?.name, 'name', { required: true, maxLength: 100 }),
    validateEmail(req.body?.email, 'email', { required: true }),
    validateString(req.body?.password, 'password', { required: true, maxLength: 200, minLength: 8 })
  );
  if (err) return res.status(400).json({ error: err });
  const { name, email, password, role } = req.body;

  if (!ALLOWED_ROLES.includes(role)) {
    return res.status(400).json({ error: `role must be one of: ${ALLOWED_ROLES.join(', ')}` });
  }

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) return res.status(409).json({ error: 'Email already in use' });

  const passwordHash = bcrypt.hashSync(password, 10);
  const info = db.prepare(
    'INSERT INTO users (email, password_hash, name, role) VALUES (?, ?, ?, ?)'
  ).run(email, passwordHash, name, role);

  const created = db.prepare('SELECT id, email, name, role, avatar FROM users WHERE id = ?').get(info.lastInsertRowid);
  res.status(201).json(created);
});

router.delete('/:id', (req, res) => {
  const id = Number(req.params.id);
  const target = db.prepare('SELECT id, role FROM users WHERE id = ?').get(id);
  if (!target) return res.status(404).json({ error: 'User not found' });

  if (id === req.user.id) {
    return res.status(400).json({ error: "You can't delete your own account while logged in" });
  }
  if (target.role === 'admin') {
    const adminCount = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin'").get().count;
    if (adminCount <= 1) {
      return res.status(400).json({ error: 'Cannot delete the last remaining admin account' });
    }
  }

  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ deleted: true });
});

export default router;
