import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeEach } from 'vitest';
import {
  demandMultiplierForDay,
  estimateBaselineDemand,
  expectedSimulatorDailyDemand,
} from '../../lib/simulatorDemand.js';
import { getBaselineDemand, invalidateBaselineDemandCache } from '../../simulation.js';
import { resetSchema, seedBase, FIXTURE } from '../setup/fixture.js';
import db from '../../db/connection.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Regression tests for the simulator double-counting its own demand boosts: the baseline
// used to be the plain average of historical units_sold (which already includes weekend
// x1.3, holiday, and promotion x2 days), and advanceOneDay() then applied those
// multipliers again — inflating simulated demand ~26% over the seed data and ratcheting
// further on every restart, since the re-estimated baseline then included inflated
// simulator days. The estimator must recover the UNBOOSTED rate instead.
describe('estimateBaselineDemand', () => {
  it('recovers the unboosted baseline from boosted days', () => {
    // True baseline 2/day. Each row's units are exactly baseline x that day's multiplier:
    // plain Thursday, weekend Saturday (x1.3), Black Friday window Thursday (x2.2),
    // flash-promotion Thursday (x2), and a weekend+promotion+Black Friday day (x1.3x2x2.2).
    const rows = [
      { skuId: 'A', date: '2026-01-15', unitsSold: 2, isWeekend: 0, isPromotion: 0, isStockout: 0 },
      { skuId: 'A', date: '2026-01-17', unitsSold: 2.6, isWeekend: 1, isPromotion: 0, isStockout: 0 },
      { skuId: 'A', date: '2026-11-26', unitsSold: 4.4, isWeekend: 0, isPromotion: 0, isStockout: 0 },
      { skuId: 'A', date: '2026-01-22', unitsSold: 4, isWeekend: 0, isPromotion: 1, isStockout: 0 },
      { skuId: 'A', date: '2026-11-28', unitsSold: 11.44, isWeekend: 1, isPromotion: 1, isStockout: 0 },
      // Stockout days are censored by stock, not demand — must not move the estimate.
      { skuId: 'A', date: '2026-01-16', unitsSold: 0, isWeekend: 0, isPromotion: 0, isStockout: 1 },
    ];
    expect(estimateBaselineDemand(rows).get('A')).toBeCloseTo(2, 10);
  });

  it('does not ratchet when simulator-generated days join the history', () => {
    // Deterministic stand-in for simulator output: 730 days at the exact expected units
    // (baseline x multiplier, flash promotion on a fixed 5% cadence), no Poisson noise.
    // Re-estimating from history that includes those days — what happens on restart —
    // must return the same baseline, generation after generation.
    const dates = Array.from({ length: 730 }, (_, i) => {
      const d = new Date('2026-05-21T00:00:00Z');
      d.setUTCDate(d.getUTCDate() + i);
      return d.toISOString().slice(0, 10);
    });
    const days = dates.map((date, i) => {
      const day = {
        date,
        isWeekend: [0, 6].includes(new Date(`${date}T00:00:00Z`).getUTCDay()) ? 1 : 0,
        isPromotion: i % 20 === 0 ? 1 : 0,
      };
      return { ...day, multiplier: demandMultiplierForDay(day) };
    });
    const generate = (baseline, skuId) => days.map(({ multiplier, ...day }) => (
      { skuId, ...day, unitsSold: baseline * multiplier, isStockout: 0 }
    ));

    let history = [...generate(1.3, 'A'), ...generate(3, 'B')];
    for (let generation = 0; generation < 3; generation += 1) {
      const baselines = estimateBaselineDemand(history);
      expect(baselines.get('A')).toBeCloseTo(1.3, 10);
      expect(baselines.get('B')).toBeCloseTo(3, 10);
      history = [...history, ...generate(baselines.get('A'), 'A'), ...generate(baselines.get('B'), 'B')];
    }
  });

  it('keeps the 0.5 floor for a barely-selling SKU', () => {
    const rows = [
      { skuId: 'A', date: '2026-01-15', unitsSold: 0, isWeekend: 0, isPromotion: 0, isStockout: 0 },
      { skuId: 'A', date: '2026-01-16', unitsSold: 0, isWeekend: 0, isPromotion: 0, isStockout: 0 },
    ];
    expect(estimateBaselineDemand(rows).get('A')).toBe(0.5);
  });
});

describe('getBaselineDemand (DB wiring)', () => {
  beforeEach(() => {
    resetSchema();
    seedBase();
    invalidateBaselineDemandCache();
  });

  it('normalizes stored sales and is unchanged after simulator days are appended', () => {
    const skuId = FIXTURE.products.electronics.id;
    const insertSale = db.prepare(`
      INSERT INTO sales (sku_id, date, units_sold, is_weekend, is_promotion, is_stockout, unit_price)
      VALUES (?, ?, ?, ?, ?, 0, 100)
    `);
    // Baseline 10/day: plain day, weekend day (x1.3), promotion day (x2).
    const seedDays = [
      ['2026-01-15', 10, 0, 0],
      ['2026-01-17', 13, 1, 0],
      ['2026-01-22', 20, 0, 1],
    ];
    for (const [date, units, weekend, promo] of seedDays) insertSale.run(skuId, date, units, weekend, promo);
    expect(getBaselineDemand().get(skuId)).toBeCloseTo(10, 10);

    // A restart / stop-start re-estimates from a history now containing simulator days
    // generated at that same baseline — the estimate must not move.
    for (const [date, units, weekend, promo] of seedDays) insertSale.run(skuId, date, units, weekend, promo);
    invalidateBaselineDemandCache();
    expect(getBaselineDemand().get(skuId)).toBeCloseTo(10, 10);
  });
});

describe('simulator demand vs seed/training data', () => {
  it('expected average simulator demand is within 5% of the seed average', () => {
    // The exact history seed.js loads (and the model trains on): 75 SKUs, 2024-05-20 to
    // 2026-05-20, generated as baseline x weekend x holiday x promotion. Deterministic:
    // compares EXPECTED simulator demand (flash promotion at its 1.05 expectation, no
    // Poisson sampling) against the realized non-stockout seed average, so this cannot
    // flake. The 5% tolerance absorbs the 0.5 baseline floor (11 slow SKUs sit below it,
    // worth ~+1.4% on the mean) and Poisson noise in the realized seed average; the old
    // double-counting estimator landed ~26% high, far outside it.
    const csvPath = path.join(__dirname, '../../../ai_training/smartstock_historical_data.csv');
    const lines = fs.readFileSync(csvPath, 'utf-8').trim().split(/\r?\n/);
    const header = lines[0].split(',');
    const col = Object.fromEntries(header.map((name, i) => [name, i]));
    const rows = lines.slice(1).map((line) => {
      const cols = line.split(',');
      return {
        skuId: cols[col.sku_id],
        date: cols[col.date],
        unitsSold: Number(cols[col.units_sold]),
        isWeekend: Number(cols[col.is_weekend]),
        isPromotion: Number(cols[col.is_promotion]),
        isStockout: Number(cols[col.is_stockout]),
      };
    });

    const baselines = estimateBaselineDemand(rows);
    const meanBaseline = [...baselines.values()].reduce((sum, v) => sum + v, 0) / baselines.size;
    // Pins the unboosted rate itself (~1.29) against the old boosted average (~1.61).
    expect(meanBaseline).toBeGreaterThan(1.2);
    expect(meanBaseline).toBeLessThan(1.35);

    const dates = [...new Set(rows.map((r) => r.date))].sort();
    // Expected demand is linear in the baseline, so the mean over SKUs is the mean
    // baseline times the per-unit-baseline expectation over the same calendar.
    const expectedSimulatorMean = meanBaseline * expectedSimulatorDailyDemand(1, dates);

    const nonStockout = rows.filter((r) => !r.isStockout);
    const seedMean = nonStockout.reduce((sum, r) => sum + r.unitsSold, 0) / nonStockout.length;

    const relativeDiff = Math.abs(expectedSimulatorMean - seedMean) / seedMean;
    expect(relativeDiff).toBeLessThan(0.05);
  });
});
