import { Router } from 'express';
import db from '../db/connection.js';
import { getReferenceDate, computeForecastsForProducts } from '../lib/demandForecast.js';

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

  const period = db.prepare('SELECT MIN(date) as start, MAX(date) as end FROM sales').get();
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

  res.json({ categoryStats, topProfitability, period });
});

// Real AI-driven headline for the Overview tab's "AI Insight" bar — was previously just a
// templated sentence over historical top-margin-category/top-profitability numbers (a `Math.max`
// over past data, badged "AI Insight" despite never calling the AI service). Now picks the single
// product the trained demand-forecast model itself expects to swing the most next week and reports
// that instead — a genuinely forward-looking claim, not a restated historical fact.
router.get('/ai-insight', async (req, res) => {
  const referenceDate = getReferenceDate();
  if (!referenceDate) return res.json({ insight: null });

  const products = db.prepare('SELECT id, name, category, price, stock, threshold FROM products').all();

  let forecasts;
  try {
    forecasts = await computeForecastsForProducts(products, referenceDate);
  } catch (err) {
    return res.status(502).json({ error: err.message });
  }

  // Excludes stable/near-flat products and near-zero-volume noise (a product swinging from 1 to 2
  // predicted units is technically "+100%" but not a meaningful headline) — only a real, sizeable
  // swing should ever get surfaced here.
  const meaningful = forecasts.filter((f) => f.trend !== 'stable' && (f.predictedNext7 >= 5 || f.actualLast7 >= 5));
  if (meaningful.length === 0) return res.json({ insight: null });

  const biggestMover = meaningful.reduce((a, b) => (Math.abs(b.pctChange) > Math.abs(a.pctChange) ? b : a));

  res.json({
    insight: {
      sku: biggestMover.sku,
      name: biggestMover.name,
      direction: biggestMover.trend,
      pctChange: biggestMover.pctChange,
      predictedNext7: biggestMover.predictedNext7,
    },
  });
});

export default router;
