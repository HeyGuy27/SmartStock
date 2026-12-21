import { Router } from 'express';
import db from '../db/connection.js';
import { dateOffset, getReferenceDate, predictPeriodsForProducts } from '../lib/demandForecast.js';
import { fallbackExplanation, getRecommendedRestockQty } from '../lib/restockRecommendation.js';

const router = Router();

// mode: 'units' | 'revenue'. sku: optional — scopes the totals to a single product.
function actualTotals(startDate, endDate, mode, sku) {
  const row = sku
    ? db.prepare(`
        SELECT COALESCE(SUM(s.units_sold), 0) as units, COALESCE(SUM(s.units_sold * COALESCE(s.unit_price, p.price)), 0) as revenue
        FROM sales s JOIN products p ON p.id = s.sku_id
        WHERE s.sku_id = ? AND s.date BETWEEN ? AND ?
      `).get(sku, startDate, endDate)
    : db.prepare(`
        SELECT COALESCE(SUM(s.units_sold), 0) as units, COALESCE(SUM(s.units_sold * COALESCE(s.unit_price, p.price)), 0) as revenue
        FROM sales s JOIN products p ON p.id = s.sku_id
        WHERE s.date BETWEEN ? AND ?
      `).get(startDate, endDate);
  return mode === 'revenue' ? row.revenue : row.units;
}

function classifyTrend(pctChange) {
  if (pctChange > 10) return 'rising';
  if (pctChange < -10) return 'declining';
  return 'stable';
}

// The future period's recursive day-by-day prediction (see predictPeriodsForProducts) makes one
// AI round-trip per future day — 7 for weekly, 30 for monthly — so a monthly request is genuinely
// ~4x slower than a weekly one. Since the result only actually changes once the simulation advances
// to a new reference date, cache the computed response per (referenceDate, period, mode, sku) so
// repeat toggles between already-seen states return instantly instead of recomputing every time.
const weeklyResponseCache = new Map();

router.get('/weekly', async (req, res) => {
  const chartMode = req.query.mode === 'revenue' ? 'revenue' : 'units';
  const isMonthly = req.query.period === 'monthly';
  const periodLengthDays = isMonthly ? 30 : 7;
  const periodLabel = isMonthly ? 'Month' : 'Week';
  const skuFilter = req.query.sku;
  const referenceDate = getReferenceDate();

  if (!referenceDate) {
    return res.json([1, 2, 3, 4, 5].map((n) => ({
      name: `${periodLabel} ${n}`,
      actual: n === 5 ? null : 0,
      predicted: 0,
    })));
  }

  const cacheKey = `${referenceDate}|${periodLengthDays}|${chartMode}|${skuFilter || 'all'}`;
  const cached = weeklyResponseCache.get(cacheKey);
  if (cached) return res.json(cached);

  const allProducts = db.prepare('SELECT id, category, price FROM products').all();
  const products = skuFilter ? allProducts.filter((p) => p.id === skuFilter) : allProducts;
  if (skuFilter && products.length === 0) return res.status(404).json({ error: 'Unknown SKU' });

  let periods, predictedByPeriodSku;
  try {
    ({ periods, predictedByPeriodSku } = await predictPeriodsForProducts(products, referenceDate, periodLengthDays));
  } catch (err) {
    return res.status(502).json({ error: `AI forecast service unavailable: ${err.message}` });
  }

  const result = periods.map(({ periodNum, start, end }) => {
    const isFuture = periodNum === 5;
    const predicted = Math.round(
      products.reduce((sum, p) => sum + (predictedByPeriodSku.get(`${periodNum}|${p.id}`)?.[chartMode] ?? 0), 0)
    );
    const actual = isFuture ? null : Math.round(actualTotals(start, end, chartMode, skuFilter));
    return { name: `${periodLabel} ${periodNum}`, actual, predicted };
  });

  // Once the simulation advances to a new day, every cached entry is for a stale referenceDate —
  // clear them all rather than let the cache grow for as long as the server process lives.
  for (const key of weeklyResponseCache.keys()) {
    if (!key.startsWith(`${referenceDate}|`)) weeklyResponseCache.delete(key);
  }
  weeklyResponseCache.set(cacheKey, result);

  res.json(result);
});

// Per-product detail: 5-week actual-vs-predicted chart, plus an AI-adjusted restock recommendation.
// Same caching rationale as weeklyResponseCache above — this result only changes once the
// simulation advances to a new referenceDate, so an uncached route was recomputing a 7-AI-round-trip
// forecast from scratch on every single view of a product's detail page.
const productDetailCache = new Map();

// Actual-sales-only version of the 5-week chart, for when the AI service can't produce the
// predicted series: same week windows predictPeriodsForProducts uses (period 5 is the future
// week, so its actual is null), with every predicted point null instead of a model value.
function actualOnlyChart(referenceDate, sku) {
  return [1, 2, 3, 4, 5].map((periodNum) => {
    const end = dateOffset(referenceDate, (periodNum - 4) * 7);
    const start = dateOffset(end, -6);
    return {
      name: `Week ${periodNum}`,
      actual: periodNum === 5 ? null : Math.round(actualTotals(start, end, 'units', sku)),
      predicted: null,
    };
  });
}

// Degraded product detail for when there's no AI forecast to show (service unreachable, or no
// sales history for it to learn from yet). The product/stock data doesn't depend on the AI
// service, so it must still be returned — erroring the whole response left the insight modal
// with nothing but an error message. Forecast-derived fields are null (never fabricated), and
// the restock recommendation is the static fallback, same as restockRecommendation's own
// degraded mode. Shape matches the AI-up detail below, plus forecast/forecastAvailable/
// forecastUnavailableReason so the client can explain the degraded state.
function fallbackProductDetail(product, chart, reason) {
  const explanation = fallbackExplanation(product);
  const message = reason === 'no_sales_data'
    ? `No sales history yet, so there's no AI forecast — showing the standard restock amount of ${explanation.recommendedQty} units.`
    : `AI forecast temporarily unavailable — showing the standard restock amount of ${explanation.recommendedQty} units.`;
  return {
    sku: product.id,
    name: product.name,
    img: product.img,
    category: product.category,
    price: product.price,
    stock: product.stock,
    threshold: product.threshold,
    chart,
    forecast: null,
    forecastAvailable: false,
    forecastUnavailableReason: reason,
    predictedNext7: null,
    actualLast7: chart[3]?.actual ?? null,
    pctChange: null,
    trend: null,
    daysOfStockLeft: null,
    recommendation: {
      recommendedQty: explanation.recommendedQty,
      leadTimeDays: explanation.leadTimeDays,
      usedFallback: true,
      explanation,
      message,
    },
  };
}

router.get('/product/:sku', async (req, res) => {
  const sku = req.params.sku;
  const product = db.prepare('SELECT id, name, img, category, price, stock, threshold FROM products WHERE id = ?').get(sku);
  if (!product) return res.status(404).json({ error: 'Unknown SKU' });

  const referenceDate = getReferenceDate();
  if (!referenceDate) return res.json(fallbackProductDetail(product, [], 'no_sales_data'));

  const cacheKey = `${referenceDate}|${sku}`;
  const cachedDetail = productDetailCache.get(cacheKey);
  if (cachedDetail) return res.json(cachedDetail);

  let periods, predictedByPeriodSku;
  try {
    ({ periods, predictedByPeriodSku } = await predictPeriodsForProducts([product], referenceDate, 7));
  } catch {
    // AI down: degrade to stock data + actuals + static-fallback recommendation (not cached —
    // a transient outage shouldn't stick for the rest of the simulated day). Going straight to
    // fallbackExplanation also avoids a second doomed AI round-trip via getRecommendedRestockQty.
    return res.json(fallbackProductDetail(product, actualOnlyChart(referenceDate, sku), 'ai_unavailable'));
  }

  const chart = periods.map(({ periodNum, start, end }) => {
    const isFuture = periodNum === 5;
    const predicted = Math.round(predictedByPeriodSku.get(`${periodNum}|${sku}`)?.units ?? 0);
    const actual = isFuture ? null : Math.round(actualTotals(start, end, 'units', sku));
    return { name: `Week ${periodNum}`, actual, predicted };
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

  const rec = await getRecommendedRestockQty(product, referenceDate);

  const signedPct = `${pctChange > 0 ? '+' : ''}${pctChange}%`;
  let message;
  if (rec.usedFallback) {
    message = `AI forecast temporarily unavailable — showing the standard restock amount of ${rec.recommendedQty} units.`;
  } else if (trend === 'rising') {
    message = `Demand is trending up (${signedPct} vs the model's forecast for last week). The model recommends ordering ${rec.recommendedQty} units to cover the next ${rec.leadTimeDays} days of lead time.`;
  } else if (trend === 'declining') {
    message = `Demand is trending down (${signedPct} vs the model's forecast for last week). The model recommends ordering only ${rec.recommendedQty} units to cover the next ${rec.leadTimeDays} days of lead time, avoiding excess stock.`;
  } else {
    message = `Demand looks stable (${signedPct} vs the model's forecast for last week). The model recommends ordering ${rec.recommendedQty} units to cover the next ${rec.leadTimeDays} days of lead time.`;
  }

  const dailyPredicted = predictedNext7 / 7;
  const daysOfStockLeft = dailyPredicted > 0 ? Math.round((product.stock / dailyPredicted) * 10) / 10 : null;

  const detail = {
    sku: product.id,
    name: product.name,
    img: product.img,
    category: product.category,
    price: product.price,
    stock: product.stock,
    threshold: product.threshold,
    chart,
    forecast: { predictedNext7, pctChange, trend, daysOfStockLeft },
    forecastAvailable: true,
    forecastUnavailableReason: null,
    predictedNext7,
    actualLast7,
    pctChange,
    trend,
    daysOfStockLeft,
    recommendation: {
      recommendedQty: rec.recommendedQty,
      leadTimeDays: rec.leadTimeDays,
      usedFallback: rec.usedFallback,
      explanation: rec.explanation ?? null,
      message,
    },
  };

  // Don't cache a fallback restock recommendation — that's a transient AI-timeout result, not a
  // stable prediction, and shouldn't stick around for the rest of the simulated day.
  if (!rec.usedFallback) {
    for (const key of productDetailCache.keys()) {
      if (!key.startsWith(`${referenceDate}|`)) productDetailCache.delete(key);
    }
    productDetailCache.set(cacheKey, detail);
  }

  res.json(detail);
});

// All products classified as rising/declining demand, for the Dashboard's trend-signal segments.
// Same caching rationale as weeklyResponseCache above — Dashboard.jsx polls this every 4s while a
// demo simulation is running, and an uncached route meant every single poll re-ran a 7-AI-round-trip
// forecast across all products from scratch, piling up especially badly on slower hardware.
const productsTrendCache = new Map();

router.get('/products-trend', async (req, res) => {
  const referenceDate = getReferenceDate();
  if (!referenceDate) return res.json({ rising: [], declining: [], referenceDate: null });

  const cachedTrend = productsTrendCache.get(referenceDate);
  if (cachedTrend) return res.json(cachedTrend);

  const products = db.prepare('SELECT id, name, img, category, price, stock, threshold FROM products').all();

  let periods, predictedByPeriodSku;
  try {
    ({ periods, predictedByPeriodSku } = await predictPeriodsForProducts(products, referenceDate, 7));
  } catch (err) {
    return res.status(502).json({ error: `AI forecast service unavailable: ${err.message}` });
  }

  const period4 = periods.find((p) => p.periodNum === 4);
  const results = products.map((p) => {
    const predictedNext7 = Math.round(predictedByPeriodSku.get(`5|${p.id}`)?.units ?? 0);
    const actualLast7 = Math.round(actualTotals(period4.start, period4.end, 'units', p.id));
    // Compare the model's own week-5 vs week-4 forecasts (not predicted-vs-a-single-actual-week) —
    // see the comment in /product/:sku for why: one noisy real week can otherwise flip the label
    // opposite to the trend the chart visibly shows.
    const predictedThisWeek = Math.round(predictedByPeriodSku.get(`4|${p.id}`)?.units ?? 0);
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

  const trendResult = { rising, declining, referenceDate };
  productsTrendCache.clear(); // single-key-per-referenceDate cache — old day's entry is always stale
  productsTrendCache.set(referenceDate, trendResult);

  res.json(trendResult);
});

export default router;
