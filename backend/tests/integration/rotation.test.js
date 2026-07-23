import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import { resetSchema, seedBase, seedSalesHistory, signToken } from '../setup/fixture.js';

// Exercises the real Sales Reports > Rotation endpoint (turnover ratio / DSI / tier
// classification) end to end against real seeded sales history. Asserts response shape and
// mathematical invariants (ratios non-negative, DSI only present alongside a turnover ratio,
// tier always one of the real classify() buckets) rather than one hand-computed magic number,
// since the underlying stock reconstruction is a genuinely complex ledger replay — this still
// proves the API + DB + business-logic wiring actually works end to end.
describe('GET /api/reports/rotation', () => {
  beforeEach(() => {
    resetSchema();
    seedBase();
    seedSalesHistory();
  });

  it('returns quarterly periods with well-formed product-level metrics', async () => {
    const res = await request(app)
      .get('/api/reports/rotation?type=quarterly')
      .set('Authorization', `Bearer ${signToken('admin')}`);

    expect(res.status).toBe(200);
    expect(res.body.type).toBe('quarterly');
    expect(Array.isArray(res.body.periods)).toBe(true);
    expect(res.body.periods.length).toBeGreaterThan(0);

    const period = res.body.periods.at(-1);
    expect(period).toHaveProperty('dataConfidence');
    expect(['reconstructed', 'insufficient']).toContain(period.dataConfidence);
    expect(Array.isArray(period.products)).toBe(true);

    const validTiers = ['fast', 'normal', 'slow', 'stagnant', 'unknown'];
    for (const row of period.products) {
      expect(validTiers).toContain(row.tier);
      if (row.turnoverRatio !== null) {
        expect(row.turnoverRatio).toBeGreaterThanOrEqual(0);
        // DSI is only meaningful alongside a positive turnover ratio.
        if (row.turnoverRatio > 0) expect(row.dsi).toBeGreaterThan(0);
      } else {
        expect(row.dsi).toBeNull();
      }
    }
  });

  it('rejects unauthenticated requests', async () => {
    const res = await request(app).get('/api/reports/rotation');
    expect(res.status).toBe(401);
  });
});
