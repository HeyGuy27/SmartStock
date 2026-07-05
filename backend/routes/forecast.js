import { Router } from 'express';
import db from '../db/connection.js';

const router = Router();
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

function getReferenceDate() {
  const row = db.prepare('SELECT MAX(date) as maxDate FROM sales').get();
  return row.maxDate;
}

function dateOffset(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function eachDate(startDate, endDate) {
  const dates = [];
  let cursor = startDate;
  while (cursor <= endDate) {
    dates.push(cursor);
    cursor = dateOffset(cursor, 1);
  }
  return dates;
}

function isWeekend(dateStr) {
  const day = new Date(`${dateStr}T00:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
  return day === 0 || day === 6 ? 1 : 0;
}

// Per-SKU sales history as sku_id -> Map(date -> units_sold), for computing lag/rolling features
function buildSalesHistoryMap(startDate, endDate) {
  const rows = db.prepare(`
    SELECT sku_id, date, units_sold FROM sales WHERE date BETWEEN ? AND ?
  `).all(startDate, endDate);
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.sku_id)) map.set(row.sku_id, new Map());
    map.get(row.sku_id).set(row.date, row.units_sold);
  }
  return map;
}

function unitsOn(historyMap, sku, date) {
  return historyMap.get(sku)?.get(date) ?? 0;
}

function lag7(historyMap, sku, date) {
  return unitsOn(historyMap, sku, dateOffset(date, -7));
}

function rollingMean(historyMap, sku, date, windowDays) {
  let sum = 0;
  for (let i = 1; i <= windowDays; i++) sum += unitsOn(historyMap, sku, dateOffset(date, -i));
  return sum / windowDays;
}

function actualTotals(startDate, endDate, mode) {
  const row = db.prepare(`
    SELECT
      COALESCE(SUM(s.units_sold), 0) as units,
      COALESCE(SUM(s.units_sold * p.price), 0) as revenue
    FROM sales s
    JOIN products p ON p.id = s.sku_id
    WHERE s.date BETWEEN ? AND ?
  `).get(startDate, endDate);
  return mode === 'revenue' ? row.revenue : row.units;
}

router.get('/weekly', async (req, res) => {
  const chartMode = req.query.mode === 'revenue' ? 'revenue' : 'units';
  const referenceDate = getReferenceDate();

  if (!referenceDate) {
    return res.json([
      { name: 'Week 1', actual: 0, predicted: 0 },
      { name: 'Week 2', actual: 0, predicted: 0 },
      { name: 'Week 3', actual: 0, predicted: 0 },
      { name: 'Week 4', actual: 0, predicted: 0 },
      { name: 'Week 5', actual: null, predicted: 0 },
    ]);
  }

  // 5 sequential 7-day windows: weeks 1-4 are historical (have real actuals), week 5 is pure future (forecast only)
  const weeks = [1, 2, 3, 4, 5].map((weekNum) => {
    const end = dateOffset(referenceDate, (weekNum - 4) * 7);
    const start = dateOffset(end, -6);
    return { weekNum, start, end };
  });

  const products = db.prepare('SELECT id, category, price FROM products').all();

  // 28 days of lookback needed before the earliest forecast date, for the rolling_mean_28 feature
  const historyMap = buildSalesHistoryMap(dateOffset(weeks[0].start, -28), referenceDate);

  // Build one big batch of feature rows for the AI service: every product x every day across all 5 weeks
  const items = [];
  const rowMeta = []; // parallel array: { weekNum, price }
  weeks.forEach(({ weekNum, start, end }) => {
    eachDate(start, end).forEach((date) => {
      const weekend = isWeekend(date);
      products.forEach((p) => {
        items.push({
          sku_id: p.id,
          category: p.category,
          price: p.price,
          date,
          is_weekend: weekend,
          is_promotion: 0,
          lag_7: lag7(historyMap, p.id, date),
          rolling_mean_14: rollingMean(historyMap, p.id, date, 14),
          rolling_mean_28: rollingMean(historyMap, p.id, date, 28),
        });
        rowMeta.push({ weekNum, price: p.price });
      });
    });
  });

  let predictions;
  try {
    const aiRes = await fetch(`${AI_SERVICE_URL}/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ items }),
    });
    if (!aiRes.ok) throw new Error(`AI service returned ${aiRes.status}`);
    ({ predictions } = await aiRes.json());
  } catch (err) {
    return res.status(502).json({ error: `AI forecast service unavailable: ${err.message}` });
  }

  const predictedByWeek = {};
  predictions.forEach((unitsPredicted, i) => {
    const { weekNum, price } = rowMeta[i];
    if (!predictedByWeek[weekNum]) predictedByWeek[weekNum] = { units: 0, revenue: 0 };
    predictedByWeek[weekNum].units += unitsPredicted;
    predictedByWeek[weekNum].revenue += unitsPredicted * price;
  });

  const result = weeks.map(({ weekNum, start, end }) => {
    const isFuture = weekNum === 5;
    const predicted = Math.round(predictedByWeek[weekNum]?.[chartMode] ?? 0);
    const actual = isFuture ? null : Math.round(actualTotals(start, end, chartMode));
    return { name: `Week ${weekNum}`, actual, predicted };
  });

  res.json(result);
});

export default router;
