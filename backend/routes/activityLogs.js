import { Router } from 'express';
import db from '../db/connection.js';

const router = Router();

router.get('/', (req, res) => {
  const logs = db.prepare('SELECT * FROM activity_logs ORDER BY id DESC').all();
  res.json(logs);
});

export default router;
