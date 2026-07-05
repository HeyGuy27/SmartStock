import { Router } from 'express';
import db from '../db/connection.js';

const router = Router();
const COGS_RATE = 0.65;

router.get('/category-stats', (req, res) => {
  const rows = db.prepare(`
    SELECT p.category as category,
           COALESCE(SUM(s.units_sold * p.price), 0) as revenue,
           COALESCE(SUM(s.units_sold), 0) as sold
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    GROUP BY p.category
  `).all();

  const categoryStats = rows.map(r => {
    const cost = r.revenue * COGS_RATE;
    const profit = r.revenue - cost;
    const margin = r.revenue > 0 ? (profit / r.revenue) * 100 : 0;
    return {
      category: r.category,
      revenue: Math.round(r.revenue),
      profit: Math.round(profit),
      sold: r.sold,
      margin: Math.round(margin * 10) / 10,
    };
  });

  const productRows = db.prepare(`
    SELECT p.id as sku, p.name as name, p.img as img,
           COALESCE(SUM(s.units_sold), 0) as sold,
           COALESCE(SUM(s.units_sold * p.price), 0) as revenue
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    GROUP BY p.id
    ORDER BY revenue DESC
    LIMIT 5
  `).all();

  const topProfitability = productRows.map(r => {
    const cost = r.revenue * COGS_RATE;
    const profit = r.revenue - cost;
    const margin = r.revenue > 0 ? (profit / r.revenue) * 100 : 0;
    return {
      id: r.sku,
      name: r.name,
      sku: r.sku,
      img: r.img,
      sold: r.sold,
      revenue: Math.round(r.revenue),
      margin: Math.round(margin * 10) / 10,
    };
  });

  res.json({ categoryStats, topProfitability });
});

export default router;
