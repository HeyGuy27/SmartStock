import db from '../db/connection.js';

const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://localhost:8000';

export function getReferenceDate() {
  const row = db.prepare('SELECT MAX(date) as maxDate FROM sales').get();
  return row.maxDate;
}

export function dateOffset(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function eachDate(startDate, endDate) {
  const dates = [];
  let cursor = startDate;
  while (cursor <= endDate) {
    dates.push(cursor);
    cursor = dateOffset(cursor, 1);
  }
  return dates;
}

export function isWeekend(dateStr) {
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

export async function callPredict(items) {
  const aiRes = await fetch(`${AI_SERVICE_URL}/predict`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  if (!aiRes.ok) throw new Error(`AI service returned ${aiRes.status}`);
  const { predictions } = await aiRes.json();
  return predictions;
}

// Predicts total demand for each product over `windowDays` days starting at `startDate`, day by
// day, feeding each day's own prediction back into a local history map so later days' lag_7/
// rolling_mean features see real model output instead of zeros for the days that haven't
// happened yet. Only needs the 28 days of real history immediately before startDate — that's
// the deepest any single day's rolling_mean_28 ever looks back. Returns Map(sku -> totalUnits).
export async function predictDemandOverWindow(products, startDate, windowDays) {
  const historyMap = buildSalesHistoryMap(dateOffset(startDate, -28), dateOffset(startDate, -1));
  const totals = new Map(products.map((p) => [p.id, 0]));

  for (const date of eachDate(startDate, dateOffset(startDate, windowDays - 1))) {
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
      totals.set(p.id, totals.get(p.id) + unitsPredicted);
      if (!historyMap.has(p.id)) historyMap.set(p.id, new Map());
      historyMap.get(p.id).set(date, { units_sold: unitsPredicted, is_promotion: 0 });
    });
  }

  return totals;
}

// Calls the AI service for every (period x day x product) feature row, for the given product set.
// periodLengthDays: 7 for the weekly view, 30 for the monthly view — every date-window/lookback
// calculation below is already driven purely by day counts, so this is the only thing that changes
// between the two. Returns the 5 period windows plus predictions keyed by `${periodNum}|${sku}` ->
// {units, revenue}.
export async function predictPeriodsForProducts(products, referenceDate, periodLengthDays = 7) {
  // 5 sequential windows: periods 1-4 are historical (have real actuals), period 5 is pure future
  // (forecast only)
  const periods = [1, 2, 3, 4, 5].map((periodNum) => {
    const end = dateOffset(referenceDate, (periodNum - 4) * periodLengthDays);
    const start = dateOffset(end, -(periodLengthDays - 1));
    return { periodNum, start, end };
  });

  // 28 days of lookback needed before the earliest forecast date, for the rolling_mean_28 feature.
  const historyMap = buildSalesHistoryMap(dateOffset(periods[0].start, -28), referenceDate);
  const predictedByPeriodSku = new Map();

  function accumulate(periodNum, sku, price, unitsPredicted) {
    const key = `${periodNum}|${sku}`;
    if (!predictedByPeriodSku.has(key)) predictedByPeriodSku.set(key, { units: 0, revenue: 0 });
    const entry = predictedByPeriodSku.get(key);
    entry.units += unitsPredicted;
    entry.revenue += unitsPredicted * price;
  }

  // Periods 1-4 are historical backtests — every day's lag/rolling features are fully covered by
  // real sales history, so they can all be predicted in one batched call.
  const historicalPeriods = periods.filter((p) => p.periodNum !== 5);
  const historicalItems = [];
  const historicalMeta = [];
  historicalPeriods.forEach(({ periodNum, start, end }) => {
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
        historicalMeta.push({ periodNum, sku: p.id, price: p.price });
      });
    });
  });
  if (historicalItems.length > 0) {
    const preds = await callPredict(historicalItems);
    preds.forEach((val, i) => {
      const { periodNum, sku, price } = historicalMeta[i];
      accumulate(periodNum, sku, price, val);
    });
  }

  // Period 5 is pure future — predict it day-by-day (see predictDemandOverWindow) so later days'
  // rolling features see real model output instead of zeros for days that haven't happened yet.
  const futurePeriod = periods.find((p) => p.periodNum === 5);
  const futureTotals = await predictDemandOverWindow(products, futurePeriod.start, periodLengthDays);
  products.forEach((p) => accumulate(5, p.id, p.price, futureTotals.get(p.id) ?? 0));

  return { periods, predictedByPeriodSku };
}

// Same trend classification/window convention as routes/forecast.js's /product/:sku and
// /products-trend (comparing the model's own week-5 vs week-4 forecasts, not predicted-vs-a-
// single-noisy-actual-week — see that file's comment for why).
export function classifyTrend(pctChange) {
  if (pctChange > 10) return 'rising';
  if (pctChange < -10) return 'declining';
  return 'stable';
}

function actualUnitsTotal(startDate, endDate, sku) {
  return db.prepare('SELECT COALESCE(SUM(units_sold), 0) as units FROM sales WHERE sku_id = ? AND date BETWEEN ? AND ?')
    .get(sku, startDate, endDate).units;
}

// Moved here from routes/assistant.js (originally built for Atlas's get_demand_forecast tool) so
// routes/promotions.js and routes/reports.js can reuse the exact same predicted-next-week /
// trend / days-of-stock-left numbers instead of each inventing their own — was previously
// duplicated only in assistant.js.
export async function computeForecastsForProducts(products, referenceDate) {
  const { periods, predictedByPeriodSku } = await predictPeriodsForProducts(products, referenceDate, 7);
  const period4 = periods.find((p) => p.periodNum === 4);
  return products.map((product) => {
    const predictedNext7 = Math.round(predictedByPeriodSku.get(`5|${product.id}`)?.units ?? 0);
    const predictedThisWeek = Math.round(predictedByPeriodSku.get(`4|${product.id}`)?.units ?? 0);
    const actualLast7 = Math.round(actualUnitsTotal(period4.start, period4.end, product.id));
    const pctChange = predictedThisWeek > 0
      ? Math.round(((predictedNext7 - predictedThisWeek) / predictedThisWeek) * 1000) / 10
      : (predictedNext7 > 0 ? 100 : 0);
    const trend = classifyTrend(pctChange);
    const dailyPredicted = predictedNext7 / 7;
    const daysOfStockLeft = dailyPredicted > 0 ? Math.round((product.stock / dailyPredicted) * 10) / 10 : null;
    return { sku: product.id, name: product.name, stock: product.stock, predictedNext7, actualLast7, pctChange, trend, daysOfStockLeft };
  });
}
