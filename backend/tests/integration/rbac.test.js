import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import { resetSchema, seedBase, signToken, FIXTURE } from '../setup/fixture.js';

// Directly exercises the real Admin/Worker split described on the "Security & Permissions" slide
// — same requireAuth/requireRole middleware the live app uses, not a re-implementation of it.
describe('Role-based access control', () => {
  beforeEach(() => {
    resetSchema();
    seedBase();
  });

  it('lets a worker read inventory (not admin-gated)', async () => {
    const res = await request(app).get('/api/inventory').set('Authorization', `Bearer ${signToken('worker')}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
  });

  it('blocks a worker from bulk restock-all (admin-only)', async () => {
    const res = await request(app)
      .post('/api/inventory/restock-all')
      .set('Authorization', `Bearer ${signToken('worker')}`);
    expect(res.status).toBe(403);
  });

  it('allows an admin to run bulk restock-all', async () => {
    const res = await request(app)
      .post('/api/inventory/restock-all')
      .set('Authorization', `Bearer ${signToken('admin')}`);
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    // TEST-E1 (stock 10, threshold 20) is below threshold, so it should appear in the results.
    expect(res.body.some((r) => r.id === FIXTURE.products.electronics.id)).toBe(true);
  });

  it('blocks a worker from the admin-only users list', async () => {
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${signToken('worker')}`);
    expect(res.status).toBe(403);
  });

  it('allows an admin to list users', async () => {
    const res = await request(app).get('/api/users').set('Authorization', `Bearer ${signToken('admin')}`);
    expect(res.status).toBe(200);
    expect(res.body.length).toBe(2); // the seeded admin + worker
  });

  it('blocks all requests with no token at all, regardless of role', async () => {
    const res = await request(app).get('/api/inventory');
    expect(res.status).toBe(401);
  });
});
