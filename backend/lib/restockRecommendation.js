import db from '../db/connection.js';
import { predictDemandOverWindow } from './demandForecast.js';
import { getLeadTimeDays } from './leadTime.js';

// Every bucket does at most this many sequential day-by-day AI calls, regardless of the
// category's actual lead time — bounds worst-case latency to roughly what the existing weekly
// Dashboard forecast already costs. Longer lead times scale this horizon's total up linearly
// instead of running more real calls (see getRecommendedRestockQtyBatch).
const MAX_FORECAST_HORIZON_DAYS = 7;

// Live, admin-adjustable safety margin (Admin > System Configuration > Smart Restock Params),
// read directly from app_settings rather than threading it through every call site — same
// pattern as lib/exchangeRate.js's getUsdToIlsRate().
function getRestockBufferPct() {
  const row = db.prepare('SELECT restock_buffer_pct FROM app_settings WHERE id = 1').get();
  return row?.restock_buffer_pct ?? 10;
}

// The old static formula, kept as the degraded-mode target for when the AI service is slow or
// unreachable — the simulator and UI should never hang or crash on an AI hiccup. Now driven by
// the same live buffer setting as the AI-driven path below, instead of a separate hardcoded 10%.
export function staticFallbackTarget(threshold) {
  return threshold + 5 + Math.ceil((getRestockBufferPct() / 100) * threshold);
}

// Builds the human-verifiable breakdown behind a recommendation. Pure arithmetic, exported for
// unit tests. The summary's numbers reconcile exactly: targetStock = threshold +
// expectedDemandUnits + bufferUnits (AI path) or threshold + 5 + bufferUnits (fallback), and
// recommendedQty = max(0, targetStock - currentStock). expectedDemandUnits is the forecast
// rounded up; bufferUnits is whatever the buffered ceil adds on top of that, so the two always
// sum to the exact demand component used in the target.
export function buildRestockExplanation({ product, leadTimeDays, forecastHorizonDays, scaledDemand, bufferPct, usedFallback }) {
  const base = {
    currentStock: product.stock,
    threshold: product.threshold,
    leadTimeDays,
    bufferPct,
    usedFallback,
  };

  if (usedFallback) {
    const bufferUnits = Math.ceil((bufferPct / 100) * product.threshold);
    const targetStock = product.threshold + 5 + bufferUnits;
    const recommendedQty = Math.max(0, targetStock - product.stock);
    const summary = recommendedQty > 0
      ? `AI forecast unavailable — static fallback: target ${targetStock} = threshold ${product.threshold} + 5 + ${bufferPct}% buffer (${bufferUnits}); stock ${product.stock}, so order ${targetStock} − ${product.stock} = ${recommendedQty}.`
      : `AI forecast unavailable — static fallback: target ${targetStock} = threshold ${product.threshold} + 5 + ${bufferPct}% buffer (${bufferUnits}); stock ${product.stock} already covers it, no order needed.`;
    return {
      ...base,
      forecastHorizonDays: null,
      expectedDemandDuringLeadTime: null,
      expectedDemandUnits: null,
      bufferUnits,
      targetStock,
      recommendedQty,
      summary,
    };
  }

  const expectedDemandUnits = Math.ceil(scaledDemand);
  const bufferedDemand = Math.ceil(scaledDemand * (1 + bufferPct / 100));
  const bufferUnits = bufferedDemand - expectedDemandUnits;
  const targetStock = product.threshold + bufferedDemand;
  const recommendedQty = Math.max(0, targetStock - product.stock);
  const demandRounded = Math.round(scaledDemand * 10) / 10;
  const scalingNote = forecastHorizonDays < leadTimeDays
    ? ` (${forecastHorizonDays}-day forecast scaled to the ${leadTimeDays}-day lead time)`
    : '';
  const breakdown = `target ${targetStock} = threshold floor ${product.threshold} + expected demand ${expectedDemandUnits} (${demandRounded} forecast over ${leadTimeDays}-day lead time${scalingNote}, rounded up) + ${bufferPct}% buffer (${bufferUnits})`;
  const summary = recommendedQty > 0
    ? `Order ${recommendedQty}: ${breakdown}; stock ${product.stock}, so order ${targetStock} − ${product.stock} = ${recommendedQty}.`
    : `No order needed: ${breakdown}; stock ${product.stock} already covers the target.`;
  return {
    ...base,
    forecastHorizonDays,
    expectedDemandDuringLeadTime: demandRounded,
    expectedDemandUnits,
    bufferUnits,
    targetStock,
    recommendedQty,
    summary,
  };
}

// Explanation for call sites that skip the AI entirely (no sales history yet) and go straight to
// the static formula — same shape as the batch fallback path.
export function fallbackExplanation(product) {
  return buildRestockExplanation({
    product,
    leadTimeDays: getLeadTimeDays(product.category),
    forecastHorizonDays: null,
    scaledDemand: null,
    bufferPct: getRestockBufferPct(),
    usedFallback: true,
  });
}

// Self-invalidating cache so a same-day recommendation for the same SKU is never fetched twice
// from the AI service, regardless of which call site (simulator, quick restock, global restock,
// per-product insight) asked for it first. Keyed on windowDays too, but since every bucket is
// capped at MAX_FORECAST_HORIZON_DAYS this collapses to one entry per (referenceDate, sku).
const demandCache = new Map();

async function predictDemandOverWindowCached(products, referenceDate, windowDays) {
  for (const key of demandCache.keys()) {
    if (!key.startsWith(`${referenceDate}|`)) demandCache.delete(key);
  }

  const misses = products.filter((p) => !demandCache.has(`${referenceDate}|${windowDays}|${p.id}`));
  if (misses.length > 0) {
    const totals = await predictDemandOverWindow(misses, referenceDate, windowDays);
    misses.forEach((p) => {
      demandCache.set(`${referenceDate}|${windowDays}|${p.id}`, totals.get(p.id) ?? 0);
    });
  }

  return new Map(products.map((p) => [p.id, demandCache.get(`${referenceDate}|${windowDays}|${p.id}`) ?? 0]));
}

function withTimeout(promise, timeoutMs) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('AI forecast timed out')), timeoutMs)),
  ]);
}

// Sizes a reorder to cover predicted demand over the product's lead time, on top of its
// threshold as the safety-stock floor: target = threshold + expectedDemandDuringLeadTime,
// recommendedQty = target - currentStock. Falls back to the old static formula per-bucket if
// the AI service times out or errors, so a slow/unreachable AI service degrades gracefully
// instead of blocking the caller (the simulator in particular must never hang a tick).
export async function getRecommendedRestockQtyBatch(products, referenceDate, { timeoutMs = 3000 } = {}) {
  const bufferPct = getRestockBufferPct();
  const buckets = new Map(); // leadTimeDays -> products[]
  products.forEach((p) => {
    const leadTimeDays = getLeadTimeDays(p.category);
    if (!buckets.has(leadTimeDays)) buckets.set(leadTimeDays, []);
    buckets.get(leadTimeDays).push(p);
  });

  const results = new Map();

  await Promise.all(
    Array.from(buckets.entries()).map(async ([leadTimeDays, bucketProducts]) => {
      const horizon = Math.min(leadTimeDays, MAX_FORECAST_HORIZON_DAYS);
      let totals;
      let usedFallback = false;
      try {
        totals = await withTimeout(
          predictDemandOverWindowCached(bucketProducts, referenceDate, horizon),
          timeoutMs
        );
      } catch {
        usedFallback = true;
      }

      bucketProducts.forEach((p) => {
        if (usedFallback) {
          const target = staticFallbackTarget(p.threshold);
          results.set(p.id, {
            recommendedQty: Math.max(0, target - p.stock),
            leadTimeDays,
            expectedDemandDuringLeadTime: null,
            usedFallback: true,
            explanation: buildRestockExplanation({
              product: p, leadTimeDays, forecastHorizonDays: horizon,
              scaledDemand: null, bufferPct, usedFallback: true,
            }),
          });
          return;
        }
        const scaledDemand = (totals.get(p.id) ?? 0) * (leadTimeDays / horizon);
        const target = p.threshold + Math.ceil(scaledDemand * (1 + bufferPct / 100));
        results.set(p.id, {
          recommendedQty: Math.max(0, target - p.stock),
          leadTimeDays,
          expectedDemandDuringLeadTime: scaledDemand,
          usedFallback: false,
          explanation: buildRestockExplanation({
            product: p, leadTimeDays, forecastHorizonDays: horizon,
            scaledDemand, bufferPct, usedFallback: false,
          }),
        });
      });
    })
  );

  return results;
}

export async function getRecommendedRestockQty(product, referenceDate, opts) {
  const batch = await getRecommendedRestockQtyBatch([product], referenceDate, opts);
  return batch.get(product.id);
}
