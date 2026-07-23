import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import app from '../../app.js';
import { resetSchema, seedBase, FIXTURE } from '../setup/fixture.js';

describe('POST /api/auth/login', () => {
  beforeEach(() => {
    resetSchema();
    seedBase();
  });

  it('issues a token for correct credentials', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: FIXTURE.users.admin.email, password: FIXTURE.users.admin.password });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user).toMatchObject({ email: FIXTURE.users.admin.email, role: 'admin' });
  });

  it('rejects a wrong password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: FIXTURE.users.admin.email, password: 'not-the-real-password' });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatch(/invalid/i);
  });

  it('rejects an unknown email', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@test.local', password: 'whatever123' });

    expect(res.status).toBe(401);
  });

  it('rejects a request missing the password field', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: FIXTURE.users.admin.email });

    expect(res.status).toBe(400);
  });
});

describe('GET /api/auth/me', () => {
  beforeEach(() => {
    resetSchema();
    seedBase();
  });

  it('rejects a request with no token', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  it('rejects a garbage token', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer not-a-real-token');
    expect(res.status).toBe(401);
  });

  it('returns the logged-in user for a valid token', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: FIXTURE.users.worker.email, password: FIXTURE.users.worker.password });

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`);
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ email: FIXTURE.users.worker.email, role: 'worker' });
  });
});
