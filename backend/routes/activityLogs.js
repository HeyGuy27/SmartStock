import { Router } from 'express';
import db from '../db/connection.js';
import { requireRole } from '../middleware/auth.js';

const router = Router();

router.get('/', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 300, 1000);
  const { sku } = req.query;
  const logs = sku
    ? db.prepare('SELECT * FROM activity_logs WHERE sku = ? ORDER BY id DESC LIMIT ?').all(sku, limit)
    : db.prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT ?').all(limit);
  res.json(logs);
});

router.delete('/', requireRole('admin'), (req, res) => {
  db.prepare('DELETE FROM activity_logs').run();
  res.status(204).send();
});

export default router;
