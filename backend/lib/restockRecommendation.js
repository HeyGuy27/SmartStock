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
