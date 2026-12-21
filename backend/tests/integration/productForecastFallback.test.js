import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import { resetSchema, seedBase, seedSalesHistory, signToken, FIXTURE } from '../setup/fixture.js';

// The product insight modal's data source. tests/setup/env.js points AI_SERVICE_URL at a dead
// port, so every AI call here fails the way it does when the forecast service is down. The
// endpoint must degrade — 200 with the product/stock data, forecast: null, and the static
// fallback restock recommendation — instead of 502ing the whole response and leaving the modal
// showing only "Could not load forecast".
describe('GET /api/forecast/product/:sku — AI-unavailable fallback path', () => {
  beforeEach(() => {
    resetSchema();
    seedBase();
  });

  it('returns stock data, forecast: null, and the fallback recommendation when the AI service is down', async () => {
    seedSalesHistory(); // referenceDate exists, so the route really attempts (and fails) the AI call
    const product = FIXTURE.products.electronics; // stock 10, threshold 20, Electronics (lead time 14d)

    const res = await request(app)
      .get(`/api/forecast/product/${product.id}`)
      .set('Authorization', `Bearer ${signToken('admin')}`);

    expect(res.status).toBe(200);
    // Product/stock data is present even though the forecast is not.
    expect(res.body.sku).toBe(product.id);
    expect(res.body.name).toBe(product.name);
    expect(res.body.category).toBe(product.category);
    expect(res.body.price).toBe(product.price);
    expect(res.body.stock).toBe(product.stock);
    expect(res.body.threshold).toBe(product.threshold);
    // Forecast-derived fields are explicitly null, never fabricated.
    expect(res.body.forecast).toBeNull();
    expect(res.body.forecastAvailable).toBe(false);
    expect(res.body.forecastUnavailableReason).toBe('ai_unavailable');
    expect(res.body.predictedNext7).toBeNull();
    expect(res.body.pctChange).toBeNull();
    expect(res.body.trend).toBeNull();
    expect(res.body.daysOfStockLeft).toBeNull();
    // Chart keeps the real actuals; only the predicted series is missing.
    expect(res.body.chart).toHaveLength(5);
    expect(res.body.chart.every((point) => point.predicted === null)).toBe(true);
    expect(res.body.chart[3].actual).toBeGreaterThan(0);
    expect(res.body.chart[4].actual).toBeNull();
    expect(res.body.actualLast7).toBe(res.body.chart[3].actual);
    // Static fallback recommendation: target = 20 + 5 + ceil(10% of 20) = 27, order 27 - 10 = 17.
    const rec = res.body.recommendation;
    expect(rec.usedFallback).toBe(true);
    expect(rec.recommendedQty).toBe(17);
    expect(rec.leadTimeDays).toBe(14);
    expect(rec.explanation.usedFallback).toBe(true);
    expect(rec.explanation.currentStock).toBe(10);
    expect(rec.explanation.threshold).toBe(20);
    expect(rec.explanation.targetStock).toBe(27);
    expect(rec.explanation.recommendedQty).toBe(17);
    expect(rec.explanation.summary).toContain('AI forecast unavailable');
    expect(rec.message).toContain('AI forecast temporarily unavailable');
  });

  it('returns stock data with a fallback recommendation when there is no sales history yet', async () => {
    const product = FIXTURE.products.electronics; // no seedSalesHistory -> getReferenceDate() is null

    const res = await request(app)
      .get(`/api/forecast/product/${product.id}`)
      .set('Authorization', `Bearer ${signToken('admin')}`);

    expect(res.status).toBe(200);
    expect(res.body.stock).toBe(product.stock);
    expect(res.body.threshold).toBe(product.threshold);
    expect(res.body.forecast).toBeNull();
    expect(res.body.forecastAvailable).toBe(false);
    expect(res.body.forecastUnavailableReason).toBe('no_sales_data');
    expect(res.body.chart).toEqual([]);
    expect(res.body.actualLast7).toBeNull();
    expect(res.body.recommendation.usedFallback).toBe(true);
    expect(res.body.recommendation.recommendedQty).toBe(17);
    expect(res.body.recommendation.explanation.usedFallback).toBe(true);
  });

  it('still returns 404 for a product that does not exist', async () => {
    seedSalesHistory();

    const res = await request(app)
      .get('/api/forecast/product/DOES-NOT-EXIST')
      .set('Authorization', `Bearer ${signToken('admin')}`);

    expect(res.status).toBe(404);
  });
});
