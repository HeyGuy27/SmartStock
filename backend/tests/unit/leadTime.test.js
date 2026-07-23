import { describe, it, expect } from 'vitest';
import { getLeadTimeDays, LEAD_TIME_DAYS_BY_CATEGORY, DEFAULT_LEAD_TIME_DAYS } from '../../lib/leadTime.js';

describe('getLeadTimeDays', () => {
  it('returns the configured lead time for Electronics', () => {
    expect(getLeadTimeDays('Electronics')).toBe(14);
  });

  it('returns the configured lead time for Lifestyles', () => {
    expect(getLeadTimeDays('Lifestyles')).toBe(7);
  });

  it('falls back to the default lead time for Accessories (not explicitly configured)', () => {
    expect(getLeadTimeDays('Accessories')).toBe(DEFAULT_LEAD_TIME_DAYS);
  });

  it('falls back to the default lead time for an unknown category', () => {
    expect(getLeadTimeDays('Nonexistent Category')).toBe(DEFAULT_LEAD_TIME_DAYS);
  });

  it('stays in sync with the exported category map', () => {
    for (const [category, days] of Object.entries(LEAD_TIME_DAYS_BY_CATEGORY)) {
      expect(getLeadTimeDays(category)).toBe(days);
    }
  });
});
