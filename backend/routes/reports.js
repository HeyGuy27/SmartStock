import { Router } from 'express';
import db from '../db/connection.js';

const router = Router();

// Margin now comes from each product's real `cost` column (category-differentiated, seeded with
// realistic variation) rather than one flat COGS rate applied uniformly to all 75 products — so
// margin genuinely differs by category and by individual product instead of being a constant.
router.get('/category-stats', (req, res) => {
  const rows = db.prepare(`
    SELECT p.category as category,
           COALESCE(SUM(s.units_sold * COALESCE(s.unit_price, p.price)), 0) as revenue,
           COALESCE(SUM(s.units_sold * p.cost), 0) as cost,
           COALESCE(SUM(s.units_sold), 0) as sold
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    GROUP BY p.category
  `).all();

  const categoryStats = rows.map(r => {
    const profit = r.revenue - r.cost;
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
           COALESCE(SUM(s.units_sold * COALESCE(s.unit_price, p.price)), 0) as revenue,
           COALESCE(SUM(s.units_sold * p.cost), 0) as cost
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    GROUP BY p.id
    ORDER BY revenue DESC
  `).all();

  const topProfitability = productRows.map(r => {
    const profit = r.revenue - r.cost;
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
