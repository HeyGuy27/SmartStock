import { describe, it, expect, beforeEach } from 'vitest';
import { staticFallbackTarget, buildRestockExplanation } from '../../lib/restockRecommendation.js';
import { resetSchema, seedBase } from '../setup/fixture.js';
import db from '../../db/connection.js';

// staticFallbackTarget is the exact formula behind the "Reorder Point" the deck claims is
// computed "with mathematical precision" — this pins it to a hand-computed expected value rather
// than just checking it runs.
describe('staticFallbackTarget (reorder point formula)', () => {
  beforeEach(() => {
    resetSchema();
    seedBase(); // restock_buffer_pct = 10 in the fixture
  });

  it('computes threshold + 5 + ceil(bufferPct% of threshold)', () => {
    // threshold=20, bufferPct=10 -> 20 + 5 + ceil(0.1 * 20) = 20 + 5 + 2 = 27
    expect(staticFallbackTarget(20)).toBe(27);
  });

  it('rounds the buffer contribution up (ceil), not down', () => {
    // threshold=15, bufferPct=10 -> 15 + 5 + ceil(1.5) = 15 + 5 + 2 = 22
    expect(staticFallbackTarget(15)).toBe(22);
  });

  it('handles a zero threshold without going negative', () => {
    expect(staticFallbackTarget(0)).toBe(5);
  });

  it('reflects the live restock_buffer_pct setting, not a hardcoded constant', () => {
    // Change the admin-configurable buffer and confirm the formula actually reads it live.
    db.prepare('UPDATE app_settings SET restock_buffer_pct = 25 WHERE id = 1').run();
    // threshold=20, bufferPct=25 -> 20 + 5 + ceil(5) = 30
    expect(staticFallbackTarget(20)).toBe(30);
  });
});

describe('buildRestockExplanation (recommendation breakdown)', () => {
  it('AI path: components reconcile exactly with the target and order quantity', () => {
    // stock 8, threshold 20, forecast 26.4 over 5-day lead time, 10% buffer:
    // expectedDemandUnits = ceil(26.4) = 27; buffered = ceil(26.4 * 1.1) = ceil(29.04) = 30;
    // bufferUnits = 30 - 27 = 3; target = 20 + 30 = 50; order = 50 - 8 = 42.
    const ex = buildRestockExplanation({
      product: { stock: 8, threshold: 20 },
      leadTimeDays: 5, forecastHorizonDays: 5, scaledDemand: 26.4, bufferPct: 10, usedFallback: false,
    });
    expect(ex.expectedDemandDuringLeadTime).toBe(26.4);
    expect(ex.expectedDemandUnits).toBe(27);
    expect(ex.bufferUnits).toBe(3);
    expect(ex.targetStock).toBe(50);
    expect(ex.threshold + ex.expectedDemandUnits + ex.bufferUnits).toBe(ex.targetStock);
    expect(ex.recommendedQty).toBe(42);
    expect(ex.summary).toContain('Order 42');
    expect(ex.summary).toContain('target 50');
  });

  it('AI path with scaled horizon notes the scaling', () => {
    const ex = buildRestockExplanation({
      product: { stock: 10, threshold: 20 },
      leadTimeDays: 14, forecastHorizonDays: 7, scaledDemand: 40, bufferPct: 10, usedFallback: false,
    });
    // buffered = ceil(44) = 44; target = 64; order = 54
    expect(ex.targetStock).toBe(64);
    expect(ex.recommendedQty).toBe(54);
    expect(ex.summary).toContain('7-day forecast scaled to the 14-day lead time');
  });

  it('AI path: no order when stock already covers the target', () => {
    const ex = buildRestockExplanation({
      product: { stock: 100, threshold: 20 },
      leadTimeDays: 5, forecastHorizonDays: 5, scaledDemand: 10, bufferPct: 10, usedFallback: false,
    });
    expect(ex.recommendedQty).toBe(0);
    expect(ex.summary).toContain('No order needed');
  });

  it('fallback path: static formula components, AI-unavailable wording', () => {
    // threshold 20, buffer 10% -> bufferUnits = ceil(2) = 2; target = 20 + 5 + 2 = 27; order = 27 - 10 = 17
    const ex = buildRestockExplanation({
      product: { stock: 10, threshold: 20 },
      leadTimeDays: 14, forecastHorizonDays: null, scaledDemand: null, bufferPct: 10, usedFallback: true,
    });
    expect(ex.usedFallback).toBe(true);
    expect(ex.expectedDemandDuringLeadTime).toBeNull();
    expect(ex.bufferUnits).toBe(2);
    expect(ex.targetStock).toBe(27);
    expect(ex.threshold + 5 + ex.bufferUnits).toBe(ex.targetStock);
    expect(ex.recommendedQty).toBe(17);
    expect(ex.summary).toContain('AI forecast unavailable');
    expect(ex.summary).toContain('static fallback');
  });
});
