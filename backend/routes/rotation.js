import { Router } from 'express';
import db from '../db/connection.js';
import { periodKeyExpr, labelFor, boundsFor, dateOffset } from '../lib/period.js';
import { getCurrentStockMap, reconstructStockAsOfMap, getEarliestActivityDate } from '../lib/stockReconstruction.js';

const router = Router();
const DEFAULT_COUNT = { quarterly: 8, yearly: 6 };

// Annualized turnover so a quarterly ratio and a yearly ratio can be compared on one scale
// (annualized = turnoverRatio * 365/periodDays), then bucketed by standard retail rule-of-thumb
// bands. Ordered fastest-first since classify() takes the first band the ratio clears.
const TIERS = [
  { id: 'fast', min: 12 },
  { id: 'normal', min: 4 },
  { id: 'slow', min: 1 },
  { id: 'stagnant', min: -Infinity },
];

export function classify(annualizedTurnover) {
  if (annualizedTurnover == null) return 'unknown';
  return TIERS.find((t) => annualizedTurnover >= t.min).id;
}

// Inventory Rotation report: turnover ratio (units sold / average inventory) and Days Sales of
// Inventory per product and per category, per quarter or year. Average inventory is derived from
// a real reconstruction of historical stock (see stockReconstruction.js), not today's stock
// applied retroactively — so it stays honest even for products whose stock level has since
// changed a lot. Periods that predate any real restock/return activity get dataConfidence:
// 'insufficient' rather than a number computed from an all-zero event history.
router.get('/rotation', (req, res) => {
  const isQuarterly = req.query.type !== 'yearly';
  const count = Number(req.query.count) || DEFAULT_COUNT[isQuarterly ? 'quarterly' : 'yearly'];
  const periodKey = periodKeyExpr('date', isQuarterly);

  const keyRows = db.prepare(`SELECT DISTINCT ${periodKey} as periodKey FROM sales ORDER BY periodKey ASC`).all();
  const periodKeys = keyRows.map((r) => r.periodKey).slice(-count);
  if (periodKeys.length === 0) {
    return res.json({ type: isQuarterly ? 'quarterly' : 'yearly', periods: [] });
  }

  const bounds = periodKeys.map((pk) => ({ periodKey: pk, ...boundsFor(pk, isQuarterly) }));
  // N periods share N+1 boundaries (each period's end is the next period's start minus a day) —
  // only reconstruct stock once per unique cutoff, not once per period.
  const cutoffs = [dateOffset(bounds[0].start, -1), ...bounds.map((b) => b.end)];
  const stockAt = new Map(cutoffs.map((c) => [c, reconstructStockAsOfMap(c)]));

  const products = getCurrentStockMap();
  const earliestActivity = getEarliestActivityDate();

  const unitsRows = db.prepare(`
    SELECT sku_id, ${periodKey} as periodKey, COALESCE(SUM(units_sold), 0) as units
    FROM sales GROUP BY sku_id, periodKey
  `).all();
  const unitsBySkuPeriod = new Map(unitsRows.map((r) => [`${r.sku_id}|${r.periodKey}`, r.units]));

  const periods = bounds.map((b, i) => {
    const stockStartMap = stockAt.get(cutoffs[i]);
    const stockEndMap = stockAt.get(cutoffs[i + 1]);
    const periodDays = Math.round((new Date(`${b.end}T00:00:00Z`) - new Date(`${b.start}T00:00:00Z`)) / 86400000) + 1;
    const dataConfidence = (!earliestActivity || b.start < earliestActivity) ? 'insufficient' : 'reconstructed';

    const productRows = [];
    const categoryAgg = new Map();

    for (const [sku, p] of products) {
      const units = unitsBySkuPeriod.get(`${sku}|${b.periodKey}`) || 0;
      const stockStart = stockStartMap.get(sku) ?? 0;
      const stockEnd = stockEndMap.get(sku) ?? 0;
      const avgInventory = (stockStart + stockEnd) / 2;
      const valid = dataConfidence === 'reconstructed' && avgInventory > 0;
      const turnoverRatio = valid ? Math.round((units / avgInventory) * 100) / 100 : null;
      const dsi = valid && turnoverRatio > 0 ? Math.round((periodDays / turnoverRatio) * 10) / 10 : null;
      const annualized = valid && turnoverRatio != null ? turnoverRatio * (365 / periodDays) : null;
      const tier = classify(annualized);

      productRows.push({
        sku, name: p.name, img: p.img, category: p.category,
        units, stockStart, stockEnd, avgInventory: Math.round(avgInventory),
        turnoverRatio, dsi, tier,
      });

      const agg = categoryAgg.get(p.category) || { units: 0, avgInvSum: 0 };
      agg.units += units;
      agg.avgInvSum += avgInventory;
      categoryAgg.set(p.category, agg);
    }

    const categories = [...categoryAgg.entries()].map(([category, agg]) => {
      const valid = dataConfidence === 'reconstructed' && agg.avgInvSum > 0;
      const turnoverRatio = valid ? Math.round((agg.units / agg.avgInvSum) * 100) / 100 : null;
      const dsi = valid && turnoverRatio > 0 ? Math.round((periodDays / turnoverRatio) * 10) / 10 : null;
      const annualized = valid && turnoverRatio != null ? turnoverRatio * (365 / periodDays) : null;
      return { category, units: agg.units, avgInventory: Math.round(agg.avgInvSum), turnoverRatio, dsi, tier: classify(annualized) };
    });

    return {
      periodKey: b.periodKey,
      label: labelFor(b.periodKey, isQuarterly),
      start: b.start,
      end: b.end,
      days: periodDays,
      dataConfidence,
      categories,
      products: productRows,
    };
  });

  res.json({ type: isQuarterly ? 'quarterly' : 'yearly', periods });
});

export default router;
