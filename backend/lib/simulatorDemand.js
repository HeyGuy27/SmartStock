// Demand model shared by the store simulator's baseline estimation and its per-day
// generation, mirroring vite-app/src/generate_data.py (which produced the seed/training
// history in ai_training/smartstock_historical_data.csv) exactly:
//
//   expected units = baseline
//                    x 1.3 on a weekend day
//                    x holiday multiplier for the date (lib/jewishHolidays.js)
//                    x 2.0 on a flash-promotion day (rolled with 5% probability)
//
// The baseline is the UNBOOSTED rate. Estimating it as the plain average of historical
// units_sold double-counts the boosts: that average already includes weekend/holiday/
// promotion days, so applying the multipliers again in advanceOneDay() inflated simulated
// demand by roughly the average multiplier (~1.26x on the seed data), and every restart
// re-estimated the baseline from a history that included those inflated simulator days,
// ratcheting demand up again. Normalizing each historical day by its known multiplier
// (below) removes both effects: simulator-generated days normalize back to the same
// baseline they were generated from, so including them is a fixed point, not a ratchet.
import { getHolidayMultiplier } from './jewishHolidays.js';

export const WEEKEND_MULTIPLIER = 1.3;
export const FLASH_PROMOTION_MULTIPLIER = 2.0;
export const FLASH_PROMOTION_PROBABILITY = 0.05;
// Floor kept from the original estimator so a SKU with almost no (or no) selling history
// still gets some simulated demand instead of a permanently dead listing.
export const MIN_BASELINE_DEMAND = 0.5;

export function isWeekend(dateStr) {
  const day = new Date(`${dateStr}T00:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
  return day === 0 || day === 6;
}

// The combined boost a day's expected demand received over the unboosted baseline.
// holidayMultiplier is injectable so bulk callers can cache it per date (the Hebrew-
// calendar lookup is the expensive part, and a full sales history has ~75 rows per date).
export function demandMultiplierForDay({ date, isWeekend: weekend, isPromotion }, holidayMultiplier = getHolidayMultiplier(date)) {
  return (weekend ? WEEKEND_MULTIPLIER : 1)
    * holidayMultiplier
    * (isPromotion ? FLASH_PROMOTION_MULTIPLIER : 1);
}

// Estimates each SKU's unboosted baseline from sales rows
// ({ skuId, date, unitsSold, isWeekend, isPromotion, isStockout }).
//
// For Poisson demand with known per-day multipliers m_i, the maximum-likelihood estimate
// of the baseline is sum(units) / sum(m_i) — equivalently, each day's sales divided by the
// boost that day received, weighted by that boost. (Averaging only non-boosted weekdays
// would also be unbiased for the weekend/promotion part, but those days still carry the
// holiday multiplier, and it would throw away ~40% of the history.)
//
// Stockout days are excluded: their units_sold is censored by available stock (0 in the
// seed data, capped at stock in the simulator), so they say nothing about demand.
// Persisted discount-campaign days are the one imperfect case: the simulator records them
// as is_promotion=1 but boosts them by the tiered discount boost (1.10-1.65x) rather than
// the flash-sale 2.0x assumed here, so those days slightly UNDERSTATE the baseline. That
// bias is bounded by how much of a SKU's history was on discount and points away from the
// old upward ratchet, so it is accepted rather than adding a schema change to record the
// exact boost per sale.
export function estimateBaselineDemand(rows) {
  const holidayMultiplierByDate = new Map();
  const totalsBySku = new Map();

  for (const row of rows) {
    if (row.isStockout) continue;
    if (!holidayMultiplierByDate.has(row.date)) {
      holidayMultiplierByDate.set(row.date, getHolidayMultiplier(row.date));
    }
    const multiplier = demandMultiplierForDay(row, holidayMultiplierByDate.get(row.date));
    const totals = totalsBySku.get(row.skuId) ?? { units: 0, multiplierSum: 0 };
    totals.units += row.unitsSold;
    totals.multiplierSum += multiplier;
    totalsBySku.set(row.skuId, totals);
  }

  return new Map(
    [...totalsBySku.entries()].map(([skuId, { units, multiplierSum }]) => [
      skuId,
      Math.max(MIN_BASELINE_DEMAND, units / multiplierSum),
    ]),
  );
}

// Expected units/day the simulator generates for a SKU with this baseline, averaged over
// the given dates. The flash promotion is a 5% roll rather than a property of the date,
// so it enters at its expectation: 0.95 x 1 + 0.05 x 2 = 1.05. Deterministic (no Poisson
// sampling), which is what makes the seed-data regression test exact rather than flaky.
// Excludes persisted discount campaigns, which are user-created and not part of the
// seed/training demand model this is compared against.
export function expectedSimulatorDailyDemand(baseline, dates) {
  const expectedFlashMultiplier = (1 - FLASH_PROMOTION_PROBABILITY)
    + FLASH_PROMOTION_PROBABILITY * FLASH_PROMOTION_MULTIPLIER;
  const holidayMultiplierByDate = new Map();
  let total = 0;
  for (const date of dates) {
    if (!holidayMultiplierByDate.has(date)) {
      holidayMultiplierByDate.set(date, getHolidayMultiplier(date));
    }
    total += baseline
      * (isWeekend(date) ? WEEKEND_MULTIPLIER : 1)
      * holidayMultiplierByDate.get(date)
      * expectedFlashMultiplier;
  }
  return total / dates.length;
}
