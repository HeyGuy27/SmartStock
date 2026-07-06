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

// Per-SKU sales history as sku_id -> Map(date -> {units_sold, is_promotion}), for computing lag/rolling features
function buildSalesHistoryMap(startDate, endDate) {
  const rows = db.prepare(`
    SELECT sku_id, date, units_sold, is_promotion FROM sales WHERE date BETWEEN ? AND ?
  `).all(startDate, endDate);
  const map = new Map();
  for (const row of rows) {
    if (!map.has(row.sku_id)) map.set(row.sku_id, new Map());
    map.get(row.sku_id).set(row.date, row);
  }
  return map;
}

function unitsOn(historyMap, sku, date) {
  return historyMap.get(sku)?.get(date)?.units_sold ?? 0;
}

function promotionOn(historyMap, sku, date) {
  return historyMap.get(sku)?.get(date)?.is_promotion ?? 0;
}

function lag7(historyMap, sku, date) {
  return unitsOn(historyMap, sku, dateOffset(date, -7));
}

function rollingMean(historyMap, sku, date, windowDays) {
  let sum = 0;
  for (let i = 1; i <= windowDays; i++) sum += unitsOn(historyMap, sku, dateOffset(date, -i));
  return sum / windowDays;
}

// mode: 'units' | 'revenue'. sku: optional — scopes the totals to a single product.
function actualTotals(startDate, endDate, mode, sku) {
  const row = sku
    ? db.prepare(`
        SELECT COALESCE(SUM(s.units_sold), 0) as units, COALESCE(SUM(s.units_sold * p.price), 0) as revenue
        FROM sales s JOIN products p ON p.id = s.sku_id
        WHERE s.sku_id = ? AND s.date BETWEEN ? AND ?
      `).get(sku, startDate, endDate)
    : db.prepare(`
        SELECT COALESCE(SUM(s.units_sold), 0) as units, COALESCE(SUM(s.units_sold * p.price), 0) as revenue
        FROM sales s JOIN products p ON p.id = s.sku_id
        WHERE s.date BETWEEN ? AND ?
      `).get(startDate, endDate);
  return mode === 'revenue' ? row.revenue : row.units;
}

function baselineRestockQty(threshold) {
  return threshold + 5 + Math.ceil(0.1 * threshold);
}

function classifyTrend(pctChange) {
  if (pctChange > 10) return 'rising';
  if (pctChange < -10) return 'declining';
  return 'stable';
}

async function callPredict(items) {
  const aiRes = await fetch(`${AI_SERVICE_URL}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  if (!aiRes.ok) throw new Error(`AI service returned ${aiRes.status}`);
  const { predictions } = await aiRes.json();
  return predictions;
}

// Calls the AI service for every (week x day x product) feature row, for the given product set.
// Returns the 5 week windows plus predictions keyed by `${weekNum}|${sku}` -> {units, revenue}.
async function predictWeeksForProducts(products, referenceDate) {
  // 5 sequential 7-day windows: weeks 1-4 are historical (have real actuals), week 5 is pure future (forecast only)
  const weeks = [1, 2, 3, 4, 5].map((weekNum) => {
    const end = dateOffset(referenceDate, (weekNum - 4) * 7);
    const start = dateOffset(end, -6);
    return { weekNum, start, end };
  });

  // 28 days of lookback needed before the earliest forecast date, for the rolling_mean_28 feature.
  // Week 5's later days get their *predictions* appended into this same map as we go (see below),
  // so it ends up holding real history + recursively-generated future values.
  const historyMap = buildSalesHistoryMap(dateOffset(weeks[0].start, -28), referenceDate);
  const predictedByWeekSku = new Map();

  function accumulate(weekNum, sku, price, unitsPredicted) {
    const key = `${weekNum}|${sku}`;
    if (!predictedByWeekSku.has(key)) predictedByWeekSku.set(key, { units: 0, revenue: 0 });
    const entry = predictedByWeekSku.get(key);
    entry.units += unitsPredicted;
    entry.revenue += unitsPredicted * price;
  }

  // Weeks 1-4 are historical backtests — every day's lag/rolling features are fully covered by
  // real sales history, so they can all be predicted in one batched call.
  const historicalWeeks = weeks.filter((w) => w.weekNum !== 5);
  const historicalItems = [];
  const historicalMeta = [];
  historicalWeeks.forEach(({ weekNum, start, end }) => {
    eachDate(start, end).forEach((date) => {
      const weekend = isWeekend(date);
      products.forEach((p) => {
        historicalItems.push({
          sku_id: p.id,
          category: p.category,
          price: p.price,
          date,
          is_weekend: weekend,
          is_promotion: promotionOn(historyMap, p.id, date),
          lag_7: lag7(historyMap, p.id, date),
          rolling_mean_14: rollingMean(historyMap, p.id, date, 14),
          rolling_mean_28: rollingMean(historyMap, p.id, date, 28),
        });
        historicalMeta.push({ weekNum, sku: p.id, price: p.price });
      });
    });
  });
  if (historicalItems.length > 0) {
    const preds = await callPredict(historicalItems);
    preds.forEach((val, i) => {
      const { weekNum, sku, price } = historicalMeta[i];
      accumulate(weekNum, sku, price, val);
    });
  }

  // Week 5 is pure future — its later days' rolling_mean_14/28 windows reach back into days that
  // are themselves still inside week 5 (not yet real). Predicting the whole week in one batch would
  // silently treat those "hasn't happened yet" days as zero-sales days, dragging every later day's
  // features down and manufacturing a fake decline. Instead predict day-by-day, feeding each day's
  // prediction back into historyMap so the next day's lag/rolling features see a real number.
  const futureWeek = weeks.find((w) => w.weekNum === 5);
  for (const date of eachDate(futureWeek.start, futureWeek.end)) {
    const weekend = isWeekend(date);
    const dayItems = products.map((p) => ({
      sku_id: p.id,
      category: p.category,
      price: p.price,
      date,
      is_weekend: weekend,
      is_promotion: 0, // genuinely unknown for future dates — no real flag to use
      lag_7: lag7(historyMap, p.id, date),
      rolling_mean_14: rollingMean(historyMap, p.id, date, 14),
      rolling_mean_28: rollingMean(historyMap, p.id, date, 28),
    }));
    const dayPreds = await callPredict(dayItems);
    products.forEach((p, i) => {
      const unitsPredicted = dayPreds[i];
      accumulate(5, p.id, p.price, unitsPredicted);
      if (!historyMap.has(p.id)) historyMap.set(p.id, new Map());
      historyMap.get(p.id).set(date, { units_sold: unitsPredicted, is_promotion: 0 });
    });
  }

  return { weeks, predictedByWeekSku };
}

router.get('/weekly', async (req, res) => {
  const chartMode = req.query.mode === 'revenue' ? 'revenue' : 'units';
  const skuFilter = req.query.sku;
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

  const allProducts = db.prepare('SELECT id, category, price FROM products').all();
  const products = skuFilter ? allProducts.filter((p) => p.id === skuFilter) : allProducts;
  if (skuFilter && products.length === 0) return res.status(404).json({ error: 'Unknown SKU' });

  let weeks, predictedByWeekSku;
  try {
    ({ weeks, predictedByWeekSku } = await predictWeeksForProducts(products, referenceDate));
  } catch (err) {
    return res.status(502).json({ error: `AI forecast service unavailable: ${err.message}` });
  }

  const result = weeks.map(({ weekNum, start, end }) => {
    const isFuture = weekNum === 5;
    const predicted = Math.round(
      products.reduce((sum, p) => sum + (predictedByWeekSku.get(`${weekNum}|${p.id}`)?.[chartMode] ?? 0), 0)
    );
    const actual = isFuture ? null : Math.round(actualTotals(start, end, chartMode, skuFilter));
    return { name: `Week ${weekNum}`, actual, predicted };
  });

  res.json(result);
});

// Per-product detail: 5-week actual-vs-predicted chart, plus an AI-adjusted restock recommendation.
router.get('/product/:sku', async (req, res) => {
  const sku = req.params.sku;
  const product = db.prepare('SELECT id, name, img, category, price, stock, threshold FROM products WHERE id = ?').get(sku);
  if (!product) return res.status(404).json({ error: 'Unknown SKU' });

  const referenceDate = getReferenceDate();
  if (!referenceDate) return res.status(404).json({ error: 'No sales data yet' });

  let weeks, predictedByWeekSku;
  try {
    ({ weeks, predictedByWeekSku } = await predictWeeksForProducts([product], referenceDate));
  } catch (err) {
    return res.status(502).json({ error: `AI forecast service unavailable: ${err.message}` });
  }

  const chart = weeks.map(({ weekNum, start, end }) => {
    const isFuture = weekNum === 5;
    const predicted = Math.round(predictedByWeekSku.get(`${weekNum}|${sku}`)?.units ?? 0);
    const actual = isFuture ? null : Math.round(actualTotals(start, end, 'units', sku));
    return { name: `Week ${weekNum}`, actual, predicted };
  });

  const predictedNext7 = chart[4].predicted;
  const actualLast7 = chart[3].actual;
  // Trend is model-forecast-vs-model-forecast (week 5 vs week 4's own predicted value), not
  // predicted-vs-a-single-actual-week. A single real week can spike or dip from ordinary Poisson
  // noise; comparing against that noisy point made the label flip opposite to the chart's visible
  // multi-week trend whenever the most recent week happened to be unusually high or low. Comparing
  // the model's own two forecasts cancels that noise out.
  const predictedThisWeek = chart[3].predicted;
  const pctChange = predictedThisWeek > 0
    ? Math.round(((predictedNext7 - predictedThisWeek) / predictedThisWeek) * 1000) / 10
    : (predictedNext7 > 0 ? 100 : 0);
  const trend = classifyTrend(pctChange);

  const baselineQty = baselineRestockQty(product.threshold);
  const adjustedQty = Math.max(0, Math.round(baselineQty * (1 + pctChange / 100)));

  const signedPct = `${pctChange > 0 ? '+' : ''}${pctChange}%`;
  let message;
  if (trend === 'rising') {
    message = `Demand is trending up (${signedPct} vs the model's forecast for last week). Consider ordering ${adjustedQty} units on the next restock instead of the usual ${baselineQty}.`;
  } else if (trend === 'declining') {
    message = `Demand is trending down (${signedPct} vs the model's forecast for last week). Consider ordering only ${adjustedQty} units on the next restock instead of the usual ${baselineQty}, to avoid excess stock.`;
  } else {
    message = `Demand looks stable (${signedPct} vs the model's forecast for last week). The usual restock amount of ${baselineQty} units should be fine.`;
  }

  const dailyPredicted = predictedNext7 / 7;
  const daysOfStockLeft = dailyPredicted > 0 ? Math.round((product.stock / dailyPredicted) * 10) / 10 : null;

  res.json({
    sku: product.id,
    name: product.name,
    img: product.img,
    category: product.category,
    price: product.price,
    stock: product.stock,
    threshold: product.threshold,
    chart,
    predictedNext7,
    actualLast7,
    pctChange,
    trend,
    daysOfStockLeft,
    recommendation: { baselineQty, adjustedQty, message },
  });
});

// All products classified as rising/declining demand, for the Dashboard's trend-signal segments.
router.get('/products-trend', async (req, res) => {
  const referenceDate = getReferenceDate();
  if (!referenceDate) return res.json({ rising: [], declining: [], referenceDate: null });

  const products = db.prepare('SELECT id, name, img, category, price, stock, threshold FROM products').all();

  let weeks, predictedByWeekSku;
  try {
    ({ weeks, predictedByWeekSku } = await predictWeeksForProducts(products, referenceDate));
  } catch (err) {
    return res.status(502).json({ error: `AI forecast service unavailable: ${err.message}` });
  }

  const week4 = weeks.find((w) => w.weekNum === 4);
  const results = products.map((p) => {
    const predictedNext7 = Math.round(predictedByWeekSku.get(`5|${p.id}`)?.units ?? 0);
    const actualLast7 = Math.round(actualTotals(week4.start, week4.end, 'units', p.id));
    // Compare the model's own week-5 vs week-4 forecasts (not predicted-vs-a-single-actual-week) —
    // see the comment in /product/:sku for why: one noisy real week can otherwise flip the label
    // opposite to the trend the chart visibly shows.
    const predictedThisWeek = Math.round(predictedByWeekSku.get(`4|${p.id}`)?.units ?? 0);
    const pctChange = predictedThisWeek > 0
      ? Math.round(((predictedNext7 - predictedThisWeek) / predictedThisWeek) * 1000) / 10
      : (predictedNext7 > 0 ? 100 : 0);
    return {
      sku: p.id,
      name: p.name,
      img: p.img,
      category: p.category,
      stock: p.stock,
      threshold: p.threshold,
      predictedNext7,
      actualLast7,
      pctChange,
      trend: classifyTrend(pctChange),
    };
  });

  const rising = results.filter((r) => r.trend === 'rising').sort((a, b) => b.pctChange - a.pctChange);
  const declining = results.filter((r) => r.trend === 'declining').sort((a, b) => a.pctChange - b.pctChange);

  res.json({ rising, declining, referenceDate });
});

export default router;
