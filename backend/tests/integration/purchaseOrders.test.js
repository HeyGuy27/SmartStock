import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import db from '../../db/connection.js';
import { computeShrinkageMap } from '../../lib/stockReconstruction.js';
import { resetSchema, seedBase, signToken, FIXTURE } from '../setup/fixture.js';

const E1 = FIXTURE.products.electronics; // stock 10, threshold 20, cost 60
const L1 = FIXTURE.products.lifestyles; // stock 5, threshold 10, cost 25
const A1 = FIXTURE.products.accessories; // stock 50, threshold 15

const auth = (req, token) => (token ? req.set('Authorization', `Bearer ${token}`) : req);
const create = (body, token) => auth(request(app).post('/api/purchase-orders').send(body), token);
const stockOf = (sku) => db.prepare('SELECT stock FROM products WHERE id = ?').get(sku).stock;

beforeEach(() => {
  resetSchema();
  seedBase();
});

describe('purchase order lifecycle', () => {
  it('create -> receive adds stock per item, logs Restock movements, sets received_at', async () => {
    const token = signToken('admin');

    const created = await create(
      { items: [{ sku: E1.id, qty: 7 }, { sku: L1.id, qty: 3, unitCost: 20 }], note: 'Weekly order' },
      token,
    );
    expect(created.status).toBe(201);
    expect(created.body.status).toBe('ordered');
    expect(created.body.created_by_name).toBe(FIXTURE.users.admin.name);
    expect(created.body.created_at).toBeTruthy();
    expect(created.body.received_at).toBeNull();
    expect(created.body.note).toBe('Weekly order');
    expect(created.body.warning).toBeNull();
    expect(created.body.total_units).toBe(10);
    // unit_cost snapshots product cost when omitted (60), explicit value kept (20).
    expect(created.body.items.find((i) => i.sku === E1.id).unit_cost).toBe(E1.cost);
    expect(created.body.total_cost).toBe(7 * E1.cost + 3 * 20);
    // Creating an order does not move stock yet.
    expect(stockOf(E1.id)).toBe(E1.stock);

    const received = await auth(
      request(app).post(`/api/purchase-orders/${created.body.id}/receive`), token,
    );
    expect(received.status).toBe(200);
    expect(received.body.status).toBe('received');
    expect(received.body.received_at).toBeTruthy();
    expect(stockOf(E1.id)).toBe(E1.stock + 7);
    expect(stockOf(L1.id)).toBe(L1.stock + 3);

    // Each line is an explained 'Restock' movement — the same action the instant
    // restock endpoints log — so shrinkage reconstruction counts it as replenishment.
    const movements = db.prepare(
      "SELECT sku, change, reason FROM activity_logs WHERE action = 'Restock' ORDER BY sku",
    ).all();
    expect(movements).toEqual([
      { sku: E1.id, change: '+7', reason: `Purchase order #${created.body.id} received` },
      { sku: L1.id, change: '+3', reason: `Purchase order #${created.body.id} received` },
    ]);
  });

  it('received stock is explained to shrinkage reconstruction (gap stays 0)', async () => {
    const token = signToken('admin');
    // Baseline from before today, so today's Restock movement counts as a delta.
    const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
    db.prepare('INSERT INTO stock_baselines (sku_id, baseline_date, baseline_stock, last_alert_gap) VALUES (?, ?, ?, 0)')
      .run(E1.id, yesterday, E1.stock);

    const created = await create({ items: [{ sku: E1.id, qty: 12 }] }, token);
    await auth(request(app).post(`/api/purchase-orders/${created.body.id}/receive`), token);

    const shrinkage = computeShrinkageMap().get(E1.id);
    expect(shrinkage.expectedStock).toBe(E1.stock + 12);
    expect(shrinkage.currentStock).toBe(E1.stock + 12);
    expect(shrinkage.gap).toBe(0);
  });

  it('cancel leaves stock untouched and is terminal', async () => {
    const token = signToken('worker'); // same auth level as single restock / alert handling
    const created = await create({ items: [{ sku: E1.id, qty: 5 }] }, token);
    expect(created.status).toBe(201);

    const cancelled = await auth(
      request(app).post(`/api/purchase-orders/${created.body.id}/cancel`), token,
    );
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.status).toBe('cancelled');
    expect(stockOf(E1.id)).toBe(E1.stock);
    expect(db.prepare("SELECT COUNT(*) AS n FROM activity_logs WHERE action = 'Restock'").get().n).toBe(0);
  });

  it('double-receive, cancel-after-receive, receive-after-cancel and double-cancel are 409', async () => {
    const token = signToken('admin');
    const first = await create({ items: [{ sku: E1.id, qty: 5 }] }, token);
    await auth(request(app).post(`/api/purchase-orders/${first.body.id}/receive`), token);

    const doubleReceive = await auth(
      request(app).post(`/api/purchase-orders/${first.body.id}/receive`), token,
    );
    expect(doubleReceive.status).toBe(409);
    expect(stockOf(E1.id)).toBe(E1.stock + 5); // not added twice

    const cancelReceived = await auth(
      request(app).post(`/api/purchase-orders/${first.body.id}/cancel`), token,
    );
    expect(cancelReceived.status).toBe(409);

    const second = await create({ items: [{ sku: L1.id, qty: 2 }] }, token);
    await auth(request(app).post(`/api/purchase-orders/${second.body.id}/cancel`), token);
    const receiveCancelled = await auth(
      request(app).post(`/api/purchase-orders/${second.body.id}/receive`), token,
    );
    expect(receiveCancelled.status).toBe(409);
    const doubleCancel = await auth(
      request(app).post(`/api/purchase-orders/${second.body.id}/cancel`), token,
    );
    expect(doubleCancel.status).toBe(409);
    expect(stockOf(L1.id)).toBe(L1.stock);
  });

  it('list filters by status and get-one returns items; unknown ids are 404', async () => {
    const token = signToken('admin');
    const a = await create({ items: [{ sku: E1.id, qty: 1 }] }, token);
    const b = await create({ items: [{ sku: L1.id, qty: 1 }] }, token);
    await auth(request(app).post(`/api/purchase-orders/${b.body.id}/cancel`), token);

    const all = await auth(request(app).get('/api/purchase-orders'), token);
    expect(all.status).toBe(200);
    expect(all.body.map((o) => o.id)).toEqual([b.body.id, a.body.id]); // newest first

    const ordered = await auth(request(app).get('/api/purchase-orders?status=ordered'), token);
    expect(ordered.body.map((o) => o.id)).toEqual([a.body.id]);
    expect(ordered.body[0].items).toHaveLength(1);

    const one = await auth(request(app).get(`/api/purchase-orders/${a.body.id}`), token);
    expect(one.status).toBe(200);
    expect(one.body.items[0].sku).toBe(E1.id);

    for (const req of [
      request(app).get('/api/purchase-orders/9999'),
      request(app).post('/api/purchase-orders/9999/receive'),
      request(app).post('/api/purchase-orders/9999/cancel'),
      request(app).get('/api/purchase-orders/not-a-number'),
    ]) {
      const res = await auth(req, token);
      expect(res.status).toBe(404);
    }

    const badFilter = await auth(request(app).get('/api/purchase-orders?status=shipped'), token);
    expect(badFilter.status).toBe(400);
  });
});

describe('purchase order duplicate warning', () => {
  it('allows a second open order for the same SKU but returns a warning naming it', async () => {
    const token = signToken('admin');
    const first = await create({ items: [{ sku: E1.id, qty: 5 }] }, token);
    expect(first.body.warning).toBeNull();

    const second = await create(
      { items: [{ sku: E1.id, qty: 5 }, { sku: A1.id, qty: 1 }] }, token,
    );
    expect(second.status).toBe(201); // allowed, not blocked
    expect(second.body.warning).toEqual({ duplicateOpenSkus: [E1.id] });

    // Once the earlier orders are no longer open, the warning clears.
    await auth(request(app).post(`/api/purchase-orders/${first.body.id}/receive`), token);
    await auth(request(app).post(`/api/purchase-orders/${second.body.id}/cancel`), token);
    const third = await create({ items: [{ sku: E1.id, qty: 5 }] }, token);
    expect(third.body.warning).toBeNull();
  });

  it('merges duplicate SKUs within one request into a single line', async () => {
    const token = signToken('admin');
    const created = await create(
      { items: [{ sku: E1.id, qty: 2 }, { sku: E1.id, qty: 3 }] }, token,
    );
    expect(created.status).toBe(201);
    expect(created.body.items).toHaveLength(1);
    expect(created.body.items[0].qty).toBe(5);
  });
});

describe('purchase order auth and validation', () => {
  it('requires auth on every endpoint (401 without a token)', async () => {
    const token = signToken('admin');
    const created = await create({ items: [{ sku: E1.id, qty: 1 }] }, token);

    for (const req of [
      request(app).get('/api/purchase-orders'),
      request(app).get(`/api/purchase-orders/${created.body.id}`),
      request(app).post('/api/purchase-orders').send({ items: [{ sku: E1.id, qty: 1 }] }),
      request(app).post(`/api/purchase-orders/${created.body.id}/receive`),
      request(app).post(`/api/purchase-orders/${created.body.id}/cancel`),
    ]) {
      const res = await req;
      expect(res.status).toBe(401);
    }
  });

  it('rejects invalid payloads with 400 and creates nothing', async () => {
    const token = signToken('admin');
    const badBodies = [
      {},
      { items: [] },
      { items: 'not-an-array' },
      { items: [{ qty: 5 }] }, // missing sku
      { items: [{ sku: E1.id }] }, // missing qty
      { items: [{ sku: E1.id, qty: 0 }] },
      { items: [{ sku: E1.id, qty: -3 }] },
      { items: [{ sku: E1.id, qty: 1.5 }] },
      { items: [{ sku: E1.id, qty: 100_001 }] }, // over bound
      { items: [{ sku: E1.id, qty: 'lots' }] },
      { items: [{ sku: E1.id, qty: 5, unitCost: -1 }] },
      { items: [{ sku: 'NOPE-404', qty: 5 }] }, // unknown SKU
      { items: [{ sku: E1.id, qty: 5 }], note: 'x'.repeat(501) },
      { items: Array.from({ length: 101 }, () => ({ sku: E1.id, qty: 1 })) },
    ];
    for (const body of badBodies) {
      const res = await create(body, token);
      expect(res.status, JSON.stringify(body).slice(0, 80)).toBe(400);
      expect(res.body.error).toBeTruthy();
    }
    expect(db.prepare('SELECT COUNT(*) AS n FROM purchase_orders').get().n).toBe(0);
    expect(stockOf(E1.id)).toBe(E1.stock);
  });
});

describe('restock endpoints in purchase-order mode', () => {
  it('single restock with mode=purchase-order creates a PO instead of adding stock', async () => {
    const token = signToken('admin');
    // No sales history in the fixture -> deterministic static fallback:
    // target = threshold + 5 + ceil(10% of threshold) = 20 + 5 + 2 = 27, qty = 27 - 10 = 17.
    const res = await auth(
      request(app).post(`/api/inventory/${E1.id}/restock`).send({ mode: 'purchase-order' }), token,
    );
    expect(res.status).toBe(201);
    expect(res.body.stock).toBe(E1.stock); // unchanged until received
    expect(res.body.restockMeta.recommendedQty).toBe(17);
    expect(res.body.purchaseOrder.status).toBe('ordered');
    expect(res.body.purchaseOrder.items).toEqual([
      expect.objectContaining({ sku: E1.id, qty: 17 }),
    ]);
    expect(stockOf(E1.id)).toBe(E1.stock);

    // Receiving that PO is what finally moves the stock.
    await auth(request(app).post(`/api/purchase-orders/${res.body.purchaseOrder.id}/receive`), token);
    expect(stockOf(E1.id)).toBe(E1.stock + 17);
  });

  it('restock-all with mode=purchase-order creates one PO for all low-stock products', async () => {
    const token = signToken('admin');
    const res = await auth(
      request(app).post('/api/inventory/restock-all').send({ mode: 'purchase-order' }), token,
    );
    expect(res.status).toBe(201);
    expect(res.body.purchaseOrder.status).toBe('ordered');
    // E1 (10<20) and L1 (5<10) are below threshold; A1 (50>=15) is not.
    expect(res.body.items.map((i) => i.id).sort()).toEqual([E1.id, L1.id].sort());
    expect(res.body.purchaseOrder.items.map((i) => i.sku).sort()).toEqual([E1.id, L1.id].sort());
    expect(stockOf(E1.id)).toBe(E1.stock);
    expect(stockOf(L1.id)).toBe(L1.stock);
  });

  it('instant restock (Atlas/simulator path) is unchanged, and a bad mode is 400', async () => {
    const token = signToken('admin');
    const instant = await auth(request(app).post(`/api/inventory/${E1.id}/restock`), token);
    expect(instant.status).toBe(200);
    expect(instant.body.stock).toBe(E1.stock + 17);
    expect(db.prepare('SELECT COUNT(*) AS n FROM purchase_orders').get().n).toBe(0);

    const badMode = await auth(
      request(app).post(`/api/inventory/${E1.id}/restock`).send({ mode: 'whenever' }), token,
    );
    expect(badMode.status).toBe(400);
  });
});
