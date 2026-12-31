import { Router } from 'express';
import db from '../db/connection.js';
import { getReferenceDate, dateOffset, periodTotals, periodReturns, periodSupplierRefunds, pctChange, monthBounds } from '../lib/period.js';
import { computeForecastsForProducts } from '../lib/demandForecast.js';

const router = Router();

router.get('/summary', (req, res) => {
  const referenceDate = getReferenceDate();
  if (!referenceDate) {
    return res.json({
      totalSales: 0, totalReturns: 0, totalPurchase: 0, profit: 0,
      trends: { sales: 0, returns: 0, purchase: 0, profit: 0 },
      categoryBreakdown: [], topSelling: [], referenceDate: null, periodLabel: null, periodStart: null,
    });
  }

  const view = req.query.view === 'previous' ? 'previous' : 'current';

  let recentStart, recentEnd, prevStart, prevEnd, periodLabel;
  if (view === 'current') {
    // Current calendar month, in progress — capped at referenceDate since future days have no
    // sales yet. Compared against the SAME number of elapsed days from the start of last month,
    // so a 5-day-old month isn't unfairly compared against a full 30-day prior period.
    const thisMonth = monthBounds(referenceDate, 0);
    const lastMonth = monthBounds(referenceDate, 1);
    recentStart = thisMonth.start;
    recentEnd = referenceDate;
    const daysElapsed = Math.round((Date.parse(recentEnd) - Date.parse(recentStart)) / 86400000) + 1;
    prevStart = lastMonth.start;
    prevEnd = dateOffset(prevStart, daysElapsed - 1);
    periodLabel = thisMonth.label;
  } else {
    // Full previous calendar month, compared against the full month before that.
    const lastMonth = monthBounds(referenceDate, 1);
    const twoMonthsAgo = monthBounds(referenceDate, 2);
    recentStart = lastMonth.start;
    recentEnd = lastMonth.end;
    prevStart = twoMonthsAgo.start;
    prevEnd = twoMonthsAgo.end;
    periodLabel = lastMonth.label;
  }

  const recent = periodTotals(recentStart, recentEnd);
  const previous = periodTotals(prevStart, prevEnd);
  const recentReturns = periodReturns(recentStart, recentEnd);
  const prevReturns = periodReturns(prevStart, prevEnd);
  const recentRefunds = periodSupplierRefunds(recentStart, recentEnd);
  const prevRefunds = periodSupplierRefunds(prevStart, prevEnd);

  const totalSales = Math.round(recent.revenue);
  const totalReturns = Math.round(recentReturns);
  const totalPurchase = Math.round(recent.cost - recentRefunds);
  const profit = totalSales - totalPurchase;

  const prevSales = previous.revenue;
  const prevPurchase = previous.cost - prevRefunds;
  const prevProfit = prevSales - prevPurchase;

  const categoryRows = db.prepare(`
    SELECT p.category as category, COALESCE(SUM(s.units_sold * COALESCE(s.unit_price, p.price)), 0) as revenue
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    WHERE s.date BETWEEN ? AND ?
    GROUP BY p.category
  `).all(recentStart, recentEnd);

  const totalCategoryRevenue = categoryRows.reduce((sum, r) => sum + r.revenue, 0);
  const categoryBreakdown = categoryRows.map(r => ({
    name: r.category,
    value: totalCategoryRevenue > 0 ? Math.round((r.revenue / totalCategoryRevenue) * 1000) / 10 : 0,
  }));

  const topSellingRows = db.prepare(`
    SELECT p.id as sku, p.name as name, p.img as img, COALESCE(SUM(s.units_sold), 0) as unitsSold
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    WHERE s.date BETWEEN ? AND ?
    GROUP BY p.id
    ORDER BY unitsSold DESC
    LIMIT 10
  `).all(recentStart, recentEnd);

  const prevUnitsBySku = new Map(
    db.prepare(`
      SELECT sku_id, COALESCE(SUM(units_sold), 0) as units
      FROM sales
      WHERE date BETWEEN ? AND ?
      GROUP BY sku_id
    `).all(prevStart, prevEnd).map(r => [r.sku_id, r.units])
  );

  const topSelling = topSellingRows.map(r => ({
    sku: r.sku,
    name: r.name,
    img: r.img,
    unitsSold: r.unitsSold,
    trendPct: pctChange(r.unitsSold, prevUnitsBySku.get(r.sku) || 0),
  }));

  res.json({
    totalSales,
    totalReturns,
    totalPurchase,
    profit,
    trends: {
      sales: pctChange(totalSales, prevSales),
      returns: pctChange(totalReturns, prevReturns),
      purchase: pctChange(totalPurchase, prevPurchase),
      profit: pctChange(profit, prevProfit),
    },
    categoryBreakdown,
    topSelling,
    referenceDate,
    periodLabel,
    // Raw month start so the client can render the label in its own language
    // (periodLabel above is English-only, kept for API compatibility).
    periodStart: recentStart,
  });
});

// Real AI-driven "stockout risk" signal for the Dashboard's AI Insight banner — deliberately a
// DIFFERENT signal than Reports' /ai-insight (biggest % mover, already duplicated on this page as
// the On the Rise/In Decline lists) and different from the static Low Stock widget (stock <
// threshold, backward-looking): this asks "given the model's own predicted demand, which product
// will actually run out soonest?" Conditional by design — returns null (not a calm-state object)
// so the Dashboard can hide the banner entirely when nothing is urgent, unlike Reports' version.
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

  // Already-out-of-stock items (stock === 0) are a different, already-covered problem (Low Stock
  // widget), not a "will run out soon" prediction. daysOfStockLeft is null when the model predicts
  // ~zero ongoing demand, which isn't a stockout risk either.
  //
  // 7 days: the shortest real supplier lead time in the system (see lib/leadTime.js —
  // Lifestyles=7, default=10, Electronics=14), so even the fastest-replenishing category can't
  // safely react without this flag — a conservative floor, not an arbitrary one.
  const STOCKOUT_URGENCY_DAYS = 7;
  const atRisk = forecasts.filter(
    (f) => f.stock > 0 && f.daysOfStockLeft !== null && f.daysOfStockLeft < STOCKOUT_URGENCY_DAYS
  );
  if (atRisk.length === 0) return res.json({ insight: null });

  const soonest = atRisk.reduce((a, b) => (b.daysOfStockLeft < a.daysOfStockLeft ? b : a));
  res.json({
    insight: {
      sku: soonest.sku,
      name: soonest.name,
      stock: soonest.stock,
      daysOfStockLeft: soonest.daysOfStockLeft,
      predictedNext7: soonest.predictedNext7,
    },
  });
});

export default router;
