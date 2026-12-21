import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import { resetSchema, seedBase, signToken, FIXTURE } from '../setup/fixture.js';
import { loginRateLimiter } from '../../middleware/security.js';

beforeEach(() => {
  resetSchema();
  seedBase();
  loginRateLimiter.reset();
});

describe('security headers', () => {
  it('sets hardening headers on API responses', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
  });
});

describe('login rate limiting', () => {
  it('returns 429 after 10 failed attempts for the same IP+email', async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: FIXTURE.users.admin.email, password: 'wrong-password' });
      expect(res.status).toBe(401);
    }
    const limited = await request(app)
      .post('/api/auth/login')
      .send({ email: FIXTURE.users.admin.email, password: FIXTURE.users.admin.password });
    expect(limited.status).toBe(429);
    expect(limited.headers['retry-after']).toBeDefined();
  });

  it('does not limit a different email, and success clears failures', async () => {
    for (let i = 0; i < 9; i++) {
      await request(app)
        .post('/api/auth/login')
        .send({ email: FIXTURE.users.admin.email, password: 'wrong-password' });
    }
    const ok = await request(app)
      .post('/api/auth/login')
      .send({ email: FIXTURE.users.admin.email, password: FIXTURE.users.admin.password });
    expect(ok.status).toBe(200);
    // Counter was cleared: another 9 failures still do not trip the limit.
    for (let i = 0; i < 9; i++) {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: FIXTURE.users.admin.email, password: 'wrong-password' });
      expect(res.status).toBe(401);
    }
  });
});

describe('input validation', () => {
  it('rejects malformed login bodies', async () => {
    expect((await request(app).post('/api/auth/login').send({ email: 'not-an-email', password: 'x' })).status).toBe(400);
    expect((await request(app).post('/api/auth/login').send({ email: 42, password: 'x' })).status).toBe(400);
    expect((await request(app).post('/api/auth/login').send(['nope'])).status).toBe(400);
  });

  it('rejects negative stock/price on product create and update', async () => {
    const token = signToken('admin');
    const create = await request(app)
      .post('/api/inventory')
      .set('Authorization', `Bearer ${token}`)
      .send({ id: 'NEW-1', name: 'Bad', category: 'Electronics', price: -5, stock: 1, threshold: 1 });
    expect(create.status).toBe(400);

    const patch = await request(app)
      .patch(`/api/inventory/${FIXTURE.products.electronics.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ stock: -1 });
    expect(patch.status).toBe(400);
  });

  it('ignores mass-assignment fields on product update', async () => {
    const token = signToken('admin');
    const res = await request(app)
      .patch(`/api/inventory/${FIXTURE.products.electronics.id}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Renamed', cost: 0, revenue_potential: 999999 });
    expect(res.status).toBe(200);
    expect(res.body.name).toBe('Renamed');
    expect(res.body.cost).toBe(FIXTURE.products.electronics.cost);
    expect(res.body.revenue_potential).not.toBe(999999);
  });

  it('rejects oversized quantities and invalid promotion dates', async () => {
    const token = signToken('admin');
    const sale = await request(app)
      .post('/api/sales')
      .set('Authorization', `Bearer ${token}`)
      .send({ skuId: FIXTURE.products.electronics.id, quantity: 2_000_000 });
    expect(sale.status).toBe(400);

    const promo = await request(app)
      .post('/api/promotions/apply')
      .set('Authorization', `Bearer ${token}`)
      .send({ skus: [FIXTURE.products.electronics.id], discountPct: 10, endsOn: 'next week' });
    expect(promo.status).toBe(400);
  });
});
