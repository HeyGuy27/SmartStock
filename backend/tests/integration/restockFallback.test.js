import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import { resetSchema, seedBase, signToken, FIXTURE } from '../setup/fixture.js';

// Verifies the exact behavior the presentation deck describes as "Hybrid Forecasting" (slide 19):
// with no sales history yet for the AI model to learn from — or with the AI service unreachable —
// restock sizing degrades gracefully to the static formula instead of erroring or hanging.
describe('POST /api/inventory/:id/restock — AI-unavailable fallback path', () => {
  beforeEach(() => {
    resetSchema();
    seedBase(); // no sales history seeded -> getReferenceDate() returns null -> forced fallback path
  });

  it('falls back to the static formula and reports usedFallback: true', async () => {
    const product = FIXTURE.products.electronics; // stock 10, threshold 20, category Electronics (lead time 14d)

    const res = await request(app)
      .post(`/api/inventory/${product.id}/restock`)
      .set('Authorization', `Bearer ${signToken('admin')}`);

    expect(res.status).toBe(200);
    expect(res.body.restockMeta.usedFallback).toBe(true);
    expect(res.body.restockMeta.leadTimeDays).toBe(14);
    // staticFallbackTarget(20) with a 10% buffer = 20 + 5 + ceil(2) = 27; recommendedQty = 27 - 10 = 17
    expect(res.body.restockMeta.recommendedQty).toBe(17);
    expect(res.body.stock).toBe(27); // 10 + 17 applied to the product
    // Explanation breakdown reconciles with the same numbers
    const ex = res.body.restockMeta.explanation;
    expect(ex.usedFallback).toBe(true);
    expect(ex.currentStock).toBe(10);
    expect(ex.threshold).toBe(20);
    expect(ex.bufferUnits).toBe(2);
    expect(ex.targetStock).toBe(27);
    expect(ex.recommendedQty).toBe(17);
    expect(ex.summary).toContain('AI forecast unavailable');
  });

  it('returns 404 for a product that does not exist', async () => {
    const res = await request(app)
      .post('/api/inventory/DOES-NOT-EXIST/restock')
      .set('Authorization', `Bearer ${signToken('admin')}`);
    expect(res.status).toBe(404);
  });
});
