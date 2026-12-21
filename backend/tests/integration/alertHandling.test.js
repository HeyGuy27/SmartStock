import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import db from '../../db/connection.js';
import { resetSchema, seedBase, signToken, FIXTURE } from '../setup/fixture.js';

function insertAlert({ type = 'shrinkage', sku = FIXTURE.products.electronics.id, date = '2026-01-15' } = {}) {
  const info = db.prepare(`
    INSERT INTO alerts (type, severity, sku_id, message, detail, created_at, is_read)
    VALUES (?, 'high', ?, 'Test Widget is missing 12 units', '{"gap":-12}', ?, 0)
  `).run(type, sku, date);
  return Number(info.lastInsertRowid);
}

const patchStatus = (id, body, token) => {
  const req = request(app).patch(`/api/alerts/${id}/status`).send(body);
  return token ? req.set('Authorization', `Bearer ${token}`) : req;
};

beforeEach(() => {
  resetSchema();
  seedBase();
});

describe('alert handling lifecycle', () => {
  it('acknowledge -> investigate -> resolve records who/when and leaves the active list', async () => {
    const token = signToken('admin');
    const id = insertAlert();

    const ack = await patchStatus(id, { status: 'acknowledged' }, token);
    expect(ack.status).toBe(200);
    expect(ack.body.handling_status).toBe('acknowledged');
    expect(ack.body.status_updated_by_name).toBe(FIXTURE.users.admin.name);
    expect(ack.body.status_updated_at).toBeTruthy();
    expect(ack.body.is_read).toBe(1);

    const inv = await patchStatus(id, { status: 'investigating', note: 'Checking cameras' }, token);
    expect(inv.status).toBe(200);
    expect(inv.body.handling_status).toBe('investigating');

    const resolved = await patchStatus(
      id, { status: 'resolved', reason: 'theft_suspected', note: 'Gap confirmed on CCTV' }, token,
    );
    expect(resolved.status).toBe(200);
    expect(resolved.body.handling_status).toBe('resolved');
    expect(resolved.body.resolution_reason).toBe('theft_suspected');
    expect(resolved.body.resolution_note).toBe('Gap confirmed on CCTV');
    expect(resolved.body.resolved_by_name).toBe(FIXTURE.users.admin.name);
    expect(resolved.body.resolved_by_id).toBeTruthy();
    expect(resolved.body.resolved_at).toBeTruthy();
    expect(resolved.body.handling_history.map((h) => h.to_status))
      .toEqual(['acknowledged', 'investigating', 'resolved']);
    expect(resolved.body.handling_history[2].reason).toBe('theft_suspected');

    // Resolved alerts leave the active list but stay queryable.
    const active = await request(app).get('/api/alerts?unread=false')
      .set('Authorization', `Bearer ${token}`);
    expect(active.body.map((a) => a.id)).not.toContain(id);

    const withResolved = await request(app).get('/api/alerts?unread=false&includeResolved=true')
      .set('Authorization', `Bearer ${token}`);
    expect(withResolved.body.map((a) => a.id)).toContain(id);

    const history = await request(app).get('/api/alerts/history')
      .set('Authorization', `Bearer ${token}`);
    expect(history.status).toBe(200);
    expect(history.body).toHaveLength(1);
    expect(history.body[0].id).toBe(id);
    expect(history.body[0].resolution_reason).toBe('theft_suspected');
    expect(history.body[0].resolved_by_name).toBe(FIXTURE.users.admin.name);
    expect(history.body[0].handling_history).toHaveLength(3);
  });

  it('works for non-shrinkage alert types and for workers (same auth as existing endpoints)', async () => {
    const token = signToken('worker');
    const id = insertAlert({ type: 'anomaly_drop' });
    const res = await patchStatus(id, { status: 'resolved', reason: 'counting_error' }, token);
    expect(res.status).toBe(200);
    expect(res.body.resolved_by_name).toBe(FIXTURE.users.worker.name);
  });

  it('reopening clears resolution fields but keeps the history trail', async () => {
    const token = signToken('admin');
    const id = insertAlert();
    await patchStatus(id, { status: 'resolved', reason: 'damaged' }, token);

    const reopened = await patchStatus(id, { status: 'open' }, token);
    expect(reopened.status).toBe(200);
    expect(reopened.body.handling_status).toBe('open');
    expect(reopened.body.resolution_reason).toBeNull();
    expect(reopened.body.resolved_at).toBeNull();
    expect(reopened.body.handling_history.map((h) => h.to_status)).toEqual(['resolved', 'open']);

    const history = await request(app).get('/api/alerts/history')
      .set('Authorization', `Bearer ${token}`);
    expect(history.body).toHaveLength(0);
  });

  it('clear-all deletes active alerts but preserves resolved history', async () => {
    const token = signToken('admin');
    const resolvedId = insertAlert();
    const activeId = insertAlert({ sku: FIXTURE.products.lifestyles.id });
    await patchStatus(resolvedId, { status: 'resolved', reason: 'supplier_shortfall' }, token);

    const clear = await request(app).delete('/api/alerts')
      .set('Authorization', `Bearer ${token}`);
    expect(clear.status).toBe(204);

    const history = await request(app).get('/api/alerts/history')
      .set('Authorization', `Bearer ${token}`);
    expect(history.body.map((a) => a.id)).toEqual([resolvedId]);
    const remaining = db.prepare('SELECT id FROM alerts').all().map((r) => r.id);
    expect(remaining).not.toContain(activeId);
  });
});

describe('alert handling validation and auth', () => {
  it('rejects bad status, bad/missing reason, other without note, and oversized notes', async () => {
    const token = signToken('admin');
    const id = insertAlert();

    expect((await patchStatus(id, { status: 'done' }, token)).status).toBe(400);
    expect((await patchStatus(id, {}, token)).status).toBe(400);
    expect((await patchStatus(id, { status: 'resolved' }, token)).status).toBe(400);
    expect((await patchStatus(id, { status: 'resolved', reason: 'aliens' }, token)).status).toBe(400);
    expect((await patchStatus(id, { status: 'resolved', reason: 'other' }, token)).status).toBe(400);
    expect((await patchStatus(id, { status: 'resolved', reason: 'other', note: '   ' }, token)).status).toBe(400);
    expect((await patchStatus(id, { status: 'acknowledged', reason: 'damaged' }, token)).status).toBe(400);
    expect((await patchStatus(
      id, { status: 'resolved', reason: 'damaged', note: 'x'.repeat(501) }, token,
    )).status).toBe(400);
    expect((await patchStatus(id, ['nope'], token)).status).toBe(400);

    // None of the rejected attempts changed the alert.
    const row = db.prepare('SELECT handling_status FROM alerts WHERE id = ?').get(id);
    expect(row.handling_status).toBe('open');

    const ok = await patchStatus(id, { status: 'resolved', reason: 'other', note: 'Explained' }, token);
    expect(ok.status).toBe(200);
  });

  it('returns 404 for an unknown alert and 400 for a bad status filter', async () => {
    const token = signToken('admin');
    expect((await patchStatus(999999, { status: 'acknowledged' }, token)).status).toBe(404);
    const badFilter = await request(app).get('/api/alerts?status=bogus')
      .set('Authorization', `Bearer ${token}`);
    expect(badFilter.status).toBe(400);
  });

  it('requires authentication', async () => {
    const id = insertAlert();
    expect((await patchStatus(id, { status: 'acknowledged' })).status).toBe(401);
    expect((await request(app).get('/api/alerts/history')).status).toBe(401);
    expect((await request(app).get('/api/alerts')).status).toBe(401);
  });
});
