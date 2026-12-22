import { describe, it, expect, beforeEach, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import db from '../../db/connection.js';
import { resetSchema, seedBase, signToken, FIXTURE } from '../setup/fixture.js';

// Atlas write tools execute by calling this server's own routes over HTTP
// (SELF_BASE_URL = localhost:PORT), so the confirm flow needs a real listener.
let server;
beforeAll(() => { server = app.listen(4000); });
afterAll(() => server?.close());

beforeEach(() => {
  resetSchema();
  seedBase();
});

function confirm(token, toolCall) {
  return request(app).post('/api/assistant/confirm')
    .set('Authorization', `Bearer ${token}`)
    .send({ toolCall });
}

describe('Atlas audit log + undo', () => {
  it('records an apply_promotion action and undo removes it', async () => {
    const token = signToken('admin');
    const sku = FIXTURE.products.electronics.id;
    const res = await confirm(token, {
      name: 'apply_promotion',
      arguments: { sku, discountPct: 20, campaignName: 'Test Sale' },
    });
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.auditId).toBeDefined();
    expect(db.prepare(`SELECT COUNT(*) c FROM promotions WHERE sku_id = ? AND status = 'active'`).get(sku).c).toBe(1);

    const list = await request(app).get('/api/assistant/audit').set('Authorization', `Bearer ${token}`);
    expect(list.status).toBe(200);
    expect(list.body.actions[0].action).toBe('apply_promotion');
    expect(list.body.actions[0].undoable).toBe(true);

    const undo = await request(app).post(`/api/assistant/audit/${res.body.auditId}/undo`)
      .set('Authorization', `Bearer ${token}`);
    expect(undo.status).toBe(200);
    expect(db.prepare(`SELECT COUNT(*) c FROM promotions WHERE sku_id = ?`).get(sku).c).toBe(0);

    // Double-undo is rejected.
    const again = await request(app).post(`/api/assistant/audit/${res.body.auditId}/undo`)
      .set('Authorization', `Bearer ${token}`);
    expect(again.status).toBe(409);
  });

  it('undo of trigger_restock restores prior stock; diverged stock is rejected', async () => {
    const token = signToken('admin');
    const sku = FIXTURE.products.electronics.id;
    const before = db.prepare('SELECT stock FROM products WHERE id = ?').get(sku).stock;

    const res = await confirm(token, { name: 'trigger_restock', arguments: { sku } });
    expect(res.body.success).toBe(true);
    const after = db.prepare('SELECT stock FROM products WHERE id = ?').get(sku).stock;
    expect(after).toBeGreaterThan(before);

    // Simulate a later change: undo must refuse rather than clobber it.
    db.prepare('UPDATE products SET stock = stock + 3 WHERE id = ?').run(sku);
    const diverged = await request(app).post(`/api/assistant/audit/${res.body.auditId}/undo`)
      .set('Authorization', `Bearer ${token}`);
    expect(diverged.status).toBe(409);

    // Restore the recorded after-state; undo now succeeds and stock returns to before.
    db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(after, sku);
    const undo = await request(app).post(`/api/assistant/audit/${res.body.auditId}/undo`)
      .set('Authorization', `Bearer ${token}`);
    expect(undo.status).toBe(200);
    expect(db.prepare('SELECT stock FROM products WHERE id = ?').get(sku).stock).toBe(before);
  });

  it('undo of delete_promotion restores the deleted row', async () => {
    const token = signToken('admin');
    const sku = FIXTURE.products.electronics.id;
    await confirm(token, { name: 'apply_promotion', arguments: { sku, discountPct: 10 } });
    await confirm(token, { name: 'end_promotion', arguments: { sku } });
    const del = await confirm(token, { name: 'delete_promotion', arguments: { sku } });
    expect(del.body.success).toBe(true);
    expect(db.prepare('SELECT COUNT(*) c FROM promotions').get().c).toBe(0);

    const undo = await request(app).post(`/api/assistant/audit/${del.body.auditId}/undo`)
      .set('Authorization', `Bearer ${token}`);
    expect(undo.status).toBe(200);
    const row = db.prepare('SELECT * FROM promotions').get();
    expect(row.sku_id).toBe(sku);
    expect(row.status).toBe('ended');
  });

  it('audit list and undo are admin-only', async () => {
    const worker = signToken('worker');
    expect((await request(app).get('/api/assistant/audit').set('Authorization', `Bearer ${worker}`)).status).toBe(403);
    expect((await request(app).post('/api/assistant/audit/1/undo').set('Authorization', `Bearer ${worker}`)).status).toBe(403);
    expect((await request(app).get('/api/assistant/audit')).status).toBe(401);
  });
});


describe('Atlas status', () => {
  it('reports whether the local LLM assistant is configured', async () => {
    const token = signToken('admin');
    const res = await request(app).get('/api/assistant/status')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(typeof res.body.llmAvailable).toBe('boolean');
  });
});
