import { describe, it, expect, beforeEach } from 'vitest';
import { staticFallbackTarget } from '../../lib/restockRecommendation.js';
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
