import db from './db/connection.js';
import { getRecommendedRestockQtyBatch } from './lib/restockRecommendation.js';
import { getHolidayMultiplier } from './lib/jewishHolidays.js';
import {
  WEEKEND_MULTIPLIER,
  FLASH_PROMOTION_MULTIPLIER,
  FLASH_PROMOTION_PROBABILITY,
  isWeekend,
  estimateBaselineDemand,
} from './lib/simulatorDemand.js';
import { detectAnomaliesForDate } from './lib/anomalyDetection.js';
import { runShrinkageDetection, runAutomatedCycleCount } from './lib/shrinkageDetection.js';

let tickTimeoutHandle = null;
let isRunning = false;
let baselineDemandCache = null;
// The Promise of whichever advanceOneDay() call is currently executing, or null when idle — lets
// stopSimulationAndWait() below block until an in-flight tick's DB writes have actually landed.
let inFlightTick = null;

function dateOffset(dateStr, days) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Deterministic weekly cadence with no new DB state — mirrors how RFID/robot-equipped retailers
// run a full-store cycle count about once a week, vs. the passive per-tick shrinkage reconciliation
// which runs every single day regardless.
function isCycleCountDay(simDate) {
  return Math.floor(Date.parse(`${simDate}T00:00:00Z`) / 86400000) % 7 === 0;
}

// Fisher-Yates shuffle — used so each simulated day processes products in a different order,
// otherwise every "recent" list (sales feed, restocks) would forever show the same handful of
// SKUs (whichever happen to be last in the DB's natural row order), never anything else.
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Knuth's algorithm — fine for the small lambdas (a few units/day) this store deals in
function poissonRandom(lambda) {
  if (lambda <= 0) return 0;
  const L = Math.exp(-lambda);
  let k = 0;
  let p = 1;
  do {
    k += 1;
    p *= Math.random();
  } while (p > L);
  return k - 1;
}

// timestamp defaults to real wall-clock time, but simulation events pass the in-game simDate instead —
// otherwise this log would show 2026 (today) sitting next to a Live Sales Feed showing year 2031+.
function logActivity({ action, item, sku, change, timestamp, reason }) {
  db.prepare(`
    INSERT INTO activity_logs (timestamp, user, emp_id, action, item, sku, change, device_id, reason)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    timestamp || new Date().toISOString().replace('T', ' ').slice(0, 19),
    'Store Simulator',
    'SYS-SIM',
    action,
    item,
    sku,
    change,
    'SIMULATION',
    reason || null
  );
}

// Simulates an imperfect restock decision: most of the time the order is close to ideal, but
// sometimes (imagine a planner misreading a demand spike, or a supplier minimum order quantity)
// it badly over- or under-shoots. Overshooting creates real dead stock (ordered too much, it just
// sits). Undershooting means the next batch of sales gets capped by low stock, artificially
// suppressing realized demand in the training data — exactly like the original historical data
// before restocking kept things healthy. This is what lets the model see (and eventually learn to
// avoid) both failure modes, not just a world where every restock happens to be exactly right.
function pickOrderAccuracy() {
  const roll = Math.random();
  if (roll < 0.08) return 0.25 + Math.random() * 0.3;  // ~8%: badly under-order (0.25x-0.55x ideal)
  if (roll < 0.16) return 1.6 + Math.random() * 0.8;   // ~8%: badly over-order (1.6x-2.4x ideal)
  return 0.85 + Math.random() * 0.3;                    // otherwise: roughly on target (0.85x-1.15x)
}

// Real-world return-rate benchmarks by category (NRF 2025 Retail Returns Landscape / industry
// e-commerce studies): apparel/accessories run highest (13-20%, driven by fit/style fit), home
// goods average ~19%, electronics lowest of the three at 8-15% (spec-driven, less subjective).
// Sources: richpanel.com/learn/ecommerce-return-rates, capitaloneshopping.com/research/average-retail-return-rate,
// branvas.com/blogs/news/ecommerce-return-rate-by-category, statista.com (most-returned categories chart).
const CATEGORY_RETURN_RATES = {
  Electronics: 0.11,
  Lifestyles: 0.14,
  Accessories: 0.15,
};

// Of the returns above, the share that come back damaged rather than resellable — electronics are
// far more prone to shipping damage/DOA than a belt or a throw pillow, so this varies by category
// just like the return rate itself.
const CATEGORY_BROKEN_RATES = {
  Electronics: 0.30,
  Lifestyles: 0.12,
  Accessories: 0.08,
};

// Rolls how the supplier responds to a broken-item refund request: a flat chance to decline
// outright (store eats the full loss), otherwise a full or partial refund of what the store paid.
function rollSupplierDecision() {
  const roll = Math.random();
  if (roll < 0.2) return { status: 'declined', pct: 0 };
  if (roll < 0.7) return { status: 'approved_partial', pct: 0.3 + Math.random() * 0.4 };
  return { status: 'approved_full', pct: 1 };
}

// A discount doesn't just cut price — it pulls forward extra demand. Deeper cuts move more
// incremental volume, with diminishing but still-positive returns, so this is tiered by discount
// size rather than one flat "any discount = +X%" multiplier.
function demandBoostForDiscount(discountPct) {
  if (!discountPct || discountPct <= 0) return 1;
  if (discountPct < 10) return 1.10;
  if (discountPct < 20) return 1.25;
  if (discountPct < 30) return 1.45;
  return 1.65; // 30%+ off
}

// Recomputed every tick (not cached like getBaselineDemand) since promotions start/end day by
// day, unlike a product's baseline demand which is fixed for the sim's lifetime.
function getActivePromotionMap(simDate) {
  const rows = db.prepare(`
    SELECT sku_id, discount_pct FROM promotions
    WHERE status = 'active' AND starts_on <= ? AND (ends_on IS NULL OR ends_on >= ?)
  `).all(simDate, simDate);
  return new Map(rows.map(r => [r.sku_id, r.discount_pct]));
}

// Real stores lose stock to theft/damage/miscount that never gets logged as a sale, return, or
// restock — this is the only place such loss is ever injected, and it's deliberately logged under
// an action ('Shrinkage') excluded from stockReconstruction.js's MANUAL_DELTA_ACTIONS, so the
// shrinkage detector's reconciliation math is genuine arithmetic, not a disguised lookup of this
// same event.
// Small, cheap items are easy to pocket or miscount in bulk (open bins, high turnover); expensive
// items are normally secured/tagged/watched closely, so they're far less likely to go missing
// undetected. This is a per-product, per-simulated-day roll, not a fixed monthly quota — the
// probabilities below are picked so the AVERAGE aggregate count per tier works out to roughly
// 10/3/1/0 events per 30-day month, given this store's actual product counts per tier (13 under
// $100, 39 in $100-400, 17 in $400-1000, 6 at $1000+). Actual counts vary run to run since it's
// random, same as real-world shrinkage.
function shrinkageDailyProbability(price) {
  if (price < 100) return 10 / (30 * 13);   // ~10/month across this tier
  if (price < 400) return 3 / (30 * 39);    // ~3/month across this tier
  if (price < 1000) return 1 / (30 * 17);   // ~1/month across this tier
  return 0; // a $1000+ item vanishing would be noticed and investigated immediately — never happens
}

function shrinkageMaxUnits(price) {
  if (price < 100) return 5;
  if (price < 400) return 3;
  if (price < 1000) return 2;
  return 1;
}

// Each SKU's implied UNBOOSTED daily demand rate, estimated from its own non-stockout sales
// history — keeps simulated activity consistent with how that product has actually been
// selling. estimateBaselineDemand() divides each historical day by the weekend/holiday/
// promotion multiplier that day already received; averaging raw units_sold instead would
// bake those boosts into the baseline and then advanceOneDay() would apply them a second
// time. Normalizing also makes simulator-generated days safe to include: they divide back
// to the baseline they were generated from, so re-estimating after a restart (or a stop/
// start, which invalidates the cache below) is a fixed point rather than an upward ratchet.
export function getBaselineDemand() {
  if (!baselineDemandCache) {
    const rows = db.prepare(`
      SELECT sku_id AS skuId, date, units_sold AS unitsSold,
             is_weekend AS isWeekend, is_promotion AS isPromotion, is_stockout AS isStockout
      FROM sales WHERE is_stockout = 0
    `).all();
    baselineDemandCache = estimateBaselineDemand(rows);
  }
  return baselineDemandCache;
}

// The baseline is fixed while the simulation runs (a product's underlying demand rate
// doesn't drift day to day), but a fresh start re-estimates it so products added — or
// history imported — since the last run are picked up instead of falling back to the
// default rate in advanceOneDay() until the next process restart.
export function invalidateBaselineDemandCache() {
  baselineDemandCache = null;
}

async function advanceOneDay() {
  const state = db.prepare('SELECT * FROM simulation_state WHERE id = 1').get();
  const simDate = state.current_date;
  const weekend = isWeekend(simDate) ? 1 : 0;
  const holidayMultiplier = getHolidayMultiplier(simDate);

  // Apply any returns whose delay has matured as of today, BEFORE today's sales are computed,
  // so resellable returned stock is genuinely available to sell again the same day. Some matured
  // returns come back broken instead — those never restock; a supplier refund request is
  // scheduled for them instead (see pending_refund_decisions below).
  const dueReturns = db.prepare(`
    SELECT pr.*, p.name as product_name, p.category
    FROM pending_returns pr
    JOIN products p ON p.id = pr.sku_id
    WHERE pr.return_date = ?
  `).all(simDate);

  const returnDecisions = dueReturns.map(ret => ({
    ...ret,
    isBroken: Math.random() < (CATEGORY_BROKEN_RATES[ret.category] ?? 0.15),
  }));

  const applyReturns = db.transaction(() => {
    for (const ret of returnDecisions) {
      if (!ret.isBroken) {
        db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(ret.units, ret.sku_id);
        db.prepare('INSERT INTO returns (sku_id, date, units_returned) VALUES (?, ?, ?)').run(ret.sku_id, simDate, ret.units);
      } else {
        const info = db.prepare(`
          INSERT INTO returns (sku_id, date, units_returned, is_broken, refund_status)
          VALUES (?, ?, ?, 1, 'pending')
        `).run(ret.sku_id, simDate, ret.units);
        const decisionDate = dateOffset(simDate, 2 + Math.floor(Math.random() * 6)); // supplier decides in 2-7 days
        db.prepare('INSERT INTO pending_refund_decisions (return_id, decision_date) VALUES (?, ?)').run(info.lastInsertRowid, decisionDate);
      }
    }
    db.prepare('DELETE FROM pending_returns WHERE return_date = ?').run(simDate);
  });
  applyReturns();

  returnDecisions.forEach(ret => {
    if (ret.isBroken) {
      logActivity({ action: 'Refund Requested', item: ret.product_name, sku: ret.sku_id, change: '0', reason: `${ret.units} unit(s) returned broken — supplier refund requested`, timestamp: `${simDate} 00:00:00` });
    } else {
      logActivity({ action: 'Return', item: ret.product_name, sku: ret.sku_id, change: `+${ret.units}`, timestamp: `${simDate} 00:00:00` });
    }
  });

  // Resolve any supplier refund decisions whose delay has matured as of today.
  const dueRefundDecisions = db.prepare(`
    SELECT prd.id as request_id, prd.return_id, r.sku_id, r.units_returned, p.name as product_name, p.cost
    FROM pending_refund_decisions prd
    JOIN returns r ON r.id = prd.return_id
    JOIN products p ON p.id = r.sku_id
    WHERE prd.decision_date = ?
  `).all(simDate);

  const refundResolutions = dueRefundDecisions.map(req => ({
    ...req,
    decision: rollSupplierDecision(),
  }));

  const applyRefundDecisions = db.transaction(() => {
    for (const res of refundResolutions) {
      const refundAmount = Math.round(res.cost * res.units_returned * res.decision.pct * 100) / 100;
      db.prepare(`
        UPDATE returns SET refund_status = ?, refund_pct = ?, refund_amount = ?, refund_resolved_date = ?
        WHERE id = ?
      `).run(res.decision.status, res.decision.pct, refundAmount, simDate, res.return_id);
    }
    db.prepare('DELETE FROM pending_refund_decisions WHERE decision_date = ?').run(simDate);
  });
  applyRefundDecisions();

  refundResolutions.forEach(res => {
    if (res.decision.status === 'declined') {
      logActivity({ action: 'Refund Declined', item: res.product_name, sku: res.sku_id, change: '$0', reason: `Supplier declined refund for ${res.units_returned} broken unit(s)`, timestamp: `${simDate} 00:00:00` });
    } else {
      const refundAmount = Math.round(res.cost * res.units_returned * res.decision.pct * 100) / 100;
      const pctLabel = res.decision.status === 'approved_full' ? 'full' : `${Math.round(res.decision.pct * 100)}%`;
      logActivity({ action: 'Refund Approved', item: res.product_name, sku: res.sku_id, change: `+$${refundAmount.toFixed(2)}`, reason: `Supplier approved ${pctLabel} refund for ${res.units_returned} broken unit(s)`, timestamp: `${simDate} 00:00:00` });
    }
  });

  const products = shuffle(db.prepare('SELECT * FROM products').all());
  const demand = getBaselineDemand();
  const promoMap = getActivePromotionMap(simDate);

  const insertSale = db.prepare(`
    INSERT INTO sales (sku_id, date, units_sold, is_weekend, is_promotion, is_stockout, unit_price)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const updateProduct = db.prepare(`
    UPDATE products SET stock = ?, last_sold_date = ?, days_unsold = ? WHERE id = ?
  `);
  const insertPendingReturn = db.prepare(`
    INSERT INTO pending_returns (sku_id, return_date, units) VALUES (?, ?, ?)
  `);

  const restocked = [];
  const needsRestock = []; // staged inside the transaction below, resolved via an AI call after it commits
  const shrinkageEvents = [];

  const runDay = db.transaction(() => {
    for (const p of products) {
      const discountPct = promoMap.get(p.id) ?? 0;
      let expected = demand.get(p.id) ?? 2;
      if (weekend) expected *= WEEKEND_MULTIPLIER;
      expected *= holidayMultiplier;
      expected *= demandBoostForDiscount(discountPct);
      const isPromo = (Math.random() < FLASH_PROMOTION_PROBABILITY || discountPct > 0) ? 1 : 0;
      if (isPromo && discountPct === 0) expected *= FLASH_PROMOTION_MULTIPLIER; // keep the existing flash-sale-only boost; a persisted discount's boost is already applied above

      const startStock = p.stock;
      const desired = poissonRandom(expected);
      const unitsSold = Math.min(desired, startStock);
      const isStockout = desired > startStock ? 1 : 0;
      let newStock = startStock - unitsSold;

      const effectivePrice = discountPct > 0 ? p.price * (1 - discountPct / 100) : p.price;
      insertSale.run(p.id, simDate, unitsSold, weekend, isPromo, isStockout, effectivePrice);

      if (newStock > 0 && Math.random() < shrinkageDailyProbability(p.price)) {
        const maxUnits = shrinkageMaxUnits(p.price);
        const shrinkAmount = Math.min(newStock, 1 + Math.floor(Math.random() * maxUnits));
        newStock -= shrinkAmount;
        shrinkageEvents.push({ id: p.id, name: p.name, amount: shrinkAmount });
      }

      // Some of today's sale may come back as a return in a few days — not instant, since real
      // customers take time to decide/ship something back.
      if (unitsSold > 0) {
        const returnRate = CATEGORY_RETURN_RATES[p.category] ?? 0.12;
        if (Math.random() < returnRate) {
          const unitsToReturn = 1 + Math.floor(Math.random() * unitsSold);
          const delayDays = 3 + Math.floor(Math.random() * 12); // arrives 3-14 days later
          insertPendingReturn.run(p.id, dateOffset(simDate, delayDays), unitsToReturn);
        }
      }

      const newLastSoldDate = unitsSold > 0 ? simDate : p.last_sold_date;
      const newDaysUnsold = unitsSold > 0 ? 0 : (p.days_unsold || 0) + 1;

      // The actual restock amount depends on an AI forecast call, which can't happen inside this
      // synchronous transaction — just stage which products need it and at what stock they're at.
      if (newStock < p.threshold) {
        needsRestock.push({ id: p.id, name: p.name, category: p.category, price: p.price, threshold: p.threshold, stock: newStock });
      }

      updateProduct.run(newStock, newLastSoldDate, newDaysUnsold, p.id);
    }

    db.prepare('UPDATE simulation_state SET current_date = ? WHERE id = 1').run(dateOffset(simDate, 1));
  });

  runDay();

  // Outside any transaction: getRecommendedRestockQtyBatch already falls back to the static
  // formula per lead-time bucket if the AI service times out or errors, so it should never throw
  // in practice — this catch is a last-resort safety net (e.g. a genuine bug) that skips
  // restocking for today rather than crashing the tick. Self-healing: any product left
  // understocked will simply reappear in needsRestock on tomorrow's tick.
  if (needsRestock.length > 0) {
    try {
      const recMap = await getRecommendedRestockQtyBatch(needsRestock, simDate);
      const applyRestocks = db.transaction(() => {
        for (const p of needsRestock) {
          const rec = recMap.get(p.id);
          const restockAmount = Math.max(1, Math.round(rec.recommendedQty * pickOrderAccuracy()));
          db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?').run(restockAmount, p.id);
          restocked.push({ id: p.id, name: p.name, amount: restockAmount });
        }
      });
      applyRestocks();
    } catch (err) {
      console.error(`Restock batch failed for ${simDate}, will retry next tick:`, err);
    }
  }

  restocked.forEach(r => {
    logActivity({ action: 'Auto Restock', item: r.name, sku: r.id, change: `+${r.amount}`, timestamp: `${simDate} 00:00:00` });
  });

  shrinkageEvents.forEach(s => {
    logActivity({ action: 'Shrinkage', item: s.name, sku: s.id, change: `-${s.amount}`, timestamp: `${simDate} 00:00:00` });
  });

  // Both detectors are synchronous/DB-only (no AI-service call), so they're safe to run
  // unconditionally every tick with no new failure mode for the loop.
  detectAnomaliesForDate(simDate);
  runShrinkageDetection(simDate);

  // Weekly automated cycle count — a software stand-in for RFID/robot-driven full-store sweeps.
  // Only logs activity for products with an actual discrepancy; products.stock itself never
  // changes here since it's already ground truth (see shrinkageDetection.js for why).
  let cycleCountFindings = 0;
  if (isCycleCountDay(simDate)) {
    const { shortages, overages } = runAutomatedCycleCount(simDate);
    shortages.forEach(s => {
      logActivity({
        action: 'Stock Count',
        item: s.name,
        sku: s.sku,
        change: '0',
        reason: `Automated cycle count: ${s.gap} unit${s.gap === 1 ? '' : 's'} unexplained (shrinkage)`,
        timestamp: `${simDate} 00:00:00`,
      });
    });
    overages.forEach(o => {
      logActivity({
        action: 'Stock Count',
        item: o.name,
        sku: o.sku,
        change: '0',
        reason: `Automated cycle count: ${o.gap} unit${o.gap === 1 ? '' : 's'} overage vs ledger`,
        timestamp: `${simDate} 00:00:00`,
      });
    });
    cycleCountFindings = shortages.length + overages.length;
  }

  return { simDate, restockedCount: restocked.length, shrinkageCount: shrinkageEvents.length, cycleCountFindings };
}

// advanceOneDay now awaits an AI call on restock-heavy days, so a fixed-clock setInterval could
// start tick N+1 before tick N finishes — two overlapping ticks racing on simulation_state/products
// would be a real correctness bug. Instead, self-reschedule: only queue the next tick once the
// current one (including its AI work) has fully resolved. `generation` guards against a rarer
// case too: if stop() then start() both fire while a tick is still mid-AI-call, the stale tick's
// own reschedule check must not fire once it finally resolves — otherwise a stop/restart could
// spawn two independent overlapping tick chains.
let currentTickIntervalMs = 3000;
let simulationGeneration = 0;

function scheduleNextTick(generation) {
  tickTimeoutHandle = setTimeout(async () => {
    inFlightTick = advanceOneDay().catch((err) => {
      console.error('Simulation tick failed:', err);
    });
    await inFlightTick;
    inFlightTick = null;
    if (isRunning && generation === simulationGeneration) scheduleNextTick(generation);
  }, currentTickIntervalMs);
}

export function startSimulation(tickIntervalMs) {
  stopSimulation();
  invalidateBaselineDemandCache();
  currentTickIntervalMs = tickIntervalMs;
  isRunning = true;
  simulationGeneration += 1;
  db.prepare('UPDATE simulation_state SET is_running = 1, tick_interval_ms = ? WHERE id = 1').run(tickIntervalMs);
  scheduleNextTick(simulationGeneration);
}

export function setTickInterval(tickIntervalMs) {
  currentTickIntervalMs = tickIntervalMs;
  db.prepare('UPDATE simulation_state SET tick_interval_ms = ? WHERE id = 1').run(tickIntervalMs);
  // Takes effect on the next scheduled tick — same "eventually consistent" behavior as before,
  // but without cancelling a tick that's already in flight.
}

export function stopSimulation() {
  isRunning = false;
  simulationGeneration += 1; // invalidates any in-flight tick's reschedule check
  if (tickTimeoutHandle) {
    clearTimeout(tickTimeoutHandle);
    tickTimeoutHandle = null;
  }
  db.prepare('UPDATE simulation_state SET is_running = 0 WHERE id = 1').run();
}

// stopSimulation() only cancels FUTURE ticks — a tick that's already mid-flight (advanceOneDay can
// await an AI call on restock-heavy days, per the comment above scheduleNextTick) keeps running and
// still lands its DB writes after stopSimulation() returns. Found via live testing: stopping the
// simulation and immediately re-fetching inventory could return a value that then silently changed
// again moments later, once the in-flight tick finally finished. The /stop route awaits this instead
// of the bare stopSimulation(), so its response is only sent once no more writes are still pending —
// startSimulation()'s internal reset call doesn't need this, since a fresh generation already makes
// the old tick's reschedule (not its already-in-flight write) a no-op.
export async function stopSimulationAndWait() {
  stopSimulation();
  if (inFlightTick) await inFlightTick;
}

export function getSimulationStatus() {
  const row = db.prepare('SELECT * FROM simulation_state WHERE id = 1').get();
  return { ...row, is_running: !!row.is_running };
}
