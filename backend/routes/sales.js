import { Router } from 'express';
import db from '../db/connection.js';

const router = Router();

router.get('/recent', (req, res) => {
  const limit = Math.min(Number(req.query.limit) || 20, 100);
  const rows = db.prepare(`
    SELECT s.id, s.sku_id, p.name, p.img, s.date, s.units_sold, s.is_weekend, s.is_promotion
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    WHERE s.units_sold > 0
    ORDER BY s.id DESC
    LIMIT ?
  `).all(limit);
  res.json(rows);
});

export default router;
