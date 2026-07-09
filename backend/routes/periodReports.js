import { Router } from 'express';
import db from '../db/connection.js';
import { pctChange, periodKeyExpr, labelFor, boundsFor, getReferenceDate } from '../lib/period.js';

const router = Router();

const DEFAULT_COUNT = { quarterly: 8, yearly: 6 };

router.get('/periods', (req, res) => {
  const isQuarterly = req.query.type !== 'yearly';
  const count = Number(req.query.count) || DEFAULT_COUNT[isQuarterly ? 'quarterly' : 'yearly'];

  const salesKey = periodKeyExpr('s.date', isQuarterly);
  const revenueRows = db.prepare(`
    SELECT ${salesKey} as periodKey,
      COALESCE(SUM(s.units_sold * COALESCE(s.unit_price, p.price)), 0) as revenue,
      COALESCE(SUM(s.units_sold * p.cost), 0) as cost,
      COALESCE(SUM(s.units_sold), 0) as units
    FROM sales s JOIN products p ON p.id = s.sku_id
    GROUP BY periodKey
    ORDER BY periodKey ASC
  `).all();

  const returnsKey = periodKeyExpr('r.date', isQuarterly);
  const returnsRows = db.prepare(`
    SELECT ${returnsKey} as periodKey,
      COALESCE(SUM(r.units_returned * p.price), 0) as returnsValue
    FROM returns r JOIN products p ON p.id = r.sku_id
    GROUP BY periodKey
  `).all();
  const returnsByKey = new Map(returnsRows.map((r) => [r.periodKey, r.returnsValue]));

  // Supplier refunds are attributed to when the decision resolved, not the original return date —
  // same convention as periodSupplierRefunds() in lib/period.js.
  const refundsKey = periodKeyExpr('refund_resolved_date', isQuarterly);
  const refundsRows = db.prepare(`
    SELECT ${refundsKey} as periodKey,
      COALESCE(SUM(refund_amount), 0) as refundsValue
    FROM returns
    WHERE refund_amount > 0
    GROUP BY periodKey
  `).all();
  const refundsByKey = new Map(refundsRows.map((r) => [r.periodKey, r.refundsValue]));

  // Compute pctChange across the FULL history (not just the displayed window) so the earliest
  // displayed period still shows a real trend against its true predecessor, rather than showing
  // null just because that predecessor happens to fall outside the display window.
  let prevRevenue = null;
  let prevProfit = null;
  let prevUnits = null;
  const allPeriods = revenueRows.map(({ periodKey, revenue, cost, units }) => {
    const refundsValue = refundsByKey.get(periodKey) ?? 0;
    const netCost = cost - refundsValue;
    const profit = Math.round(revenue - netCost);
    const roundedRevenue = Math.round(revenue);
    const roundedUnits = Math.round(units);
    const returnsValue = Math.round(returnsByKey.get(periodKey) ?? 0);
    const entry = {
      periodKey,
      label: labelFor(periodKey, isQuarterly),
      ...boundsFor(periodKey, isQuarterly),
      revenue: roundedRevenue,
      purchase: Math.round(netCost),
      profit,
      units: roundedUnits,
      returns: returnsValue,
      pctChangeRevenue: prevRevenue === null ? null : pctChange(roundedRevenue, prevRevenue),
      pctChangeProfit: prevProfit === null ? null : pctChange(profit, prevProfit),
      pctChangeUnits: prevUnits === null ? null : pctChange(roundedUnits, prevUnits),
    };
    prevRevenue = roundedRevenue;
    prevProfit = profit;
    prevUnits = roundedUnits;
    return entry;
  });

  // Drop the current, still-in-progress period — it only has a few days of sales so far, and
  // comparing that partial total against a previous FULL period produces a misleading swing
  // (e.g. a mid-quarter reading showing as a ~90% "drop" that's really just incomplete data).
  const referenceDate = getReferenceDate();
  const completedPeriods = allPeriods.filter((p) => p.end <= referenceDate);

  res.json({ type: isQuarterly ? 'quarterly' : 'yearly', periods: completedPeriods.slice(-count) });
});

// Sales/profitability history for one product, opened from the Reports page's Product Performance
// table — a different lens from the Dashboard's AI-forecast modal: this shows what actually
// happened (real quarterly revenue/profit) rather than what the model predicts will happen next.
router.get('/product/:sku', (req, res) => {
  const { sku } = req.params;
  const product = db.prepare('SELECT id, name, img, category, price, cost FROM products WHERE id = ?').get(sku);
  if (!product) return res.status(404).json({ error: 'Unknown SKU' });

  const allTime = db.prepare(`
    SELECT COALESCE(SUM(units_sold * COALESCE(unit_price, ?)), 0) as revenue,
           COALESCE(SUM(units_sold * ?), 0) as cost,
           COALESCE(SUM(units_sold), 0) as units
    FROM sales WHERE sku_id = ?
  `).get(product.price, product.cost, sku);
  const allTimeProfit = allTime.revenue - allTime.cost;
  const allTimeMargin = allTime.revenue > 0 ? Math.round((allTimeProfit / allTime.revenue) * 1000) / 10 : 0;

  const categoryRevenue = db.prepare(`
    SELECT COALESCE(SUM(s.units_sold * p.price), 0) as revenue
    FROM sales s JOIN products p ON p.id = s.sku_id
    WHERE p.category = ?
  `).get(product.category).revenue;
  const categoryShare = categoryRevenue > 0 ? Math.round((allTime.revenue / categoryRevenue) * 1000) / 10 : 0;

  const count = Number(req.query.count) || 8;
  const salesKey = periodKeyExpr('date', true);
  const quarterRows = db.prepare(`
    SELECT ${salesKey} as periodKey,
      COALESCE(SUM(units_sold), 0) as units,
      COALESCE(SUM(units_sold * COALESCE(unit_price, ?)), 0) as revenue,
      COALESCE(SUM(units_sold * ?), 0) as cost
    FROM sales WHERE sku_id = ?
    GROUP BY periodKey
    ORDER BY periodKey ASC
  `).all(product.price, product.cost, sku);

  const quarters = quarterRows.slice(-count).map(({ periodKey, revenue, cost }) => ({
    label: labelFor(periodKey, true),
    revenue: Math.round(revenue),
    profit: Math.round(revenue - cost),
  }));

  res.json({
    sku: product.id,
    name: product.name,
    img: product.img,
    category: product.category,
    price: product.price,
    cost: product.cost,
    allTime: {
      revenue: Math.round(allTime.revenue),
      profit: Math.round(allTimeProfit),
      units: allTime.units,
      margin: allTimeMargin,
    },
    categoryShare,
    quarters,
  });
});

export default router;
