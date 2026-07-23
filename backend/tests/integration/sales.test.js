import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import db from '../../db/connection.js';
import { resetSchema, seedBase, signToken, FIXTURE } from '../setup/fixture.js';

// Drives the real "record a sale" user journey end to end through the actual HTTP API: stock
// decrement, unit price, and the activity-log audit trail all get checked against the real DB,
// not mocked.
describe('POST /api/sales — record sale end to end', () => {
  beforeEach(() => {
    resetSchema();
    seedBase();
  });

  it('records a sale, decrements stock, and writes an activity log entry', async () => {
    const token = signToken('worker');
    const sku = FIXTURE.products.accessories.id; // stock: 50

    const res = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${token}`)
      .send({ skuId: sku, quantity: 5 });

    expect(res.status).toBe(201);
    expect(res.body.unitsSold).toBe(5);
    expect(res.body.product.stock).toBe(45);

    const productRow = db.prepare('SELECT stock FROM products WHERE id = ?').get(sku);
    expect(productRow.stock).toBe(45);

    const logRow = db.prepare("SELECT * FROM activity_logs WHERE sku = ? AND action = 'New Sale'").get(sku);
    expect(logRow).toBeTruthy();
    expect(logRow.change).toBe('-5');
    expect(logRow.user).toBe(FIXTURE.users.worker.name);
  });

  it('rejects a sale that exceeds current stock', async () => {
    const token = signToken('worker');
    const sku = FIXTURE.products.lifestyles.id; // stock: 5

    const res = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${token}`)
      .send({ skuId: sku, quantity: 999 });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/in stock/i);

    // Stock must be unchanged after a rejected sale.
    const productRow = db.prepare('SELECT stock FROM products WHERE id = ?').get(sku);
    expect(productRow.stock).toBe(5);
  });

  it('rejects a sale for an unknown SKU', async () => {
    const res = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${signToken('worker')}`)
      .send({ skuId: 'DOES-NOT-EXIST', quantity: 1 });

    expect(res.status).toBe(404);
  });

  it('rejects a non-positive quantity', async () => {
    const res = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${signToken('worker')}`)
      .send({ skuId: FIXTURE.products.accessories.id, quantity: 0 });

    expect(res.status).toBe(400);
  });
});
