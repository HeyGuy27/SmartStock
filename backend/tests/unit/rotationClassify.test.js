import { describe, it, expect } from 'vitest';
import { classify } from '../../routes/rotation.js';

// Pins the exact tier boundaries used by the Sales Reports > Rotation page — the same math the
// presentation deck claims was verified "with mathematical precision." Boundaries themselves
// live in routes/rotation.js's TIERS array; this test locks their observable behavior.
describe('rotation classify (turnover tier bucketing)', () => {
  it('returns "unknown" for null/undefined turnover (insufficient data)', () => {
    expect(classify(null)).toBe('unknown');
    expect(classify(undefined)).toBe('unknown');
  });

  it('classifies exactly at the "fast" boundary (>= 12x/year)', () => {
    expect(classify(12)).toBe('fast');
    expect(classify(50)).toBe('fast');
  });

  it('classifies exactly at the "normal" boundary (>= 4x, < 12x/year)', () => {
    expect(classify(4)).toBe('normal');
    expect(classify(11.99)).toBe('normal');
  });

  it('classifies exactly at the "slow" boundary (>= 1x, < 4x/year)', () => {
    expect(classify(1)).toBe('slow');
    expect(classify(3.99)).toBe('slow');
  });

  it('classifies anything below 1x/year (including zero and negative) as "stagnant"', () => {
    expect(classify(0.99)).toBe('stagnant');
    expect(classify(0)).toBe('stagnant');
    expect(classify(-5)).toBe('stagnant');
  });
});
