import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createLogger } from '../../shared/logger.js';
import { buildTestConfig } from '../../test/config.js';
import { createAuthRateLimiters } from './rate-limiters.js';

const limits = {
  login: { limit: 3, windowMs: 60_000 },
  register: { limit: 2, windowMs: 60_000 },
  refresh: { limit: 2, windowMs: 60_000 },
};

/** A login-like route that succeeds only with the right password. */
function buildApp() {
  const limiters = createAuthRateLimiters(limits);
  const routes = express.Router();
  routes.post('/login', limiters.login, (req, res) => {
    const body = req.body as { password?: string };
    res.status(body.password === 'right' ? 200 : 401).json({});
  });
  routes.post('/register', limiters.register, (_req, res) => {
    res.status(201).json({});
  });
  const config = buildTestConfig();
  return createApp({ config, logger: createLogger(config), routers: [routes] });
}

describe('authentication rate limiters', () => {
  it('blocks a login after the allowed number of failed attempts', async () => {
    const app = buildApp();

    for (let attempt = 0; attempt < 3; attempt++) {
      expect((await request(app).post('/login').send({ password: 'wrong' })).status).toBe(401);
    }
    const blocked = await request(app).post('/login').send({ password: 'wrong' });

    expect(blocked.status).toBe(429);
    expect(blocked.body).toMatchObject({ code: 'TOO_MANY_REQUESTS', status: 429 });
    expect(blocked.headers['content-type']).toMatch(/application\/problem\+json/);
  });

  it('tells the client when to retry', async () => {
    const app = buildApp();
    for (let attempt = 0; attempt < 3; attempt++) {
      await request(app).post('/login').send({ password: 'wrong' });
    }

    const blocked = await request(app).post('/login').send({ password: 'wrong' });

    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect(Number(blocked.headers['retry-after'])).toBeLessThanOrEqual(60);
  });

  it('does not count successful logins', async () => {
    const app = buildApp();

    for (let attempt = 0; attempt < 10; attempt++) {
      expect((await request(app).post('/login').send({ password: 'right' })).status).toBe(200);
    }
  });

  it('keeps blocking correct credentials while the client is over the limit', async () => {
    const app = buildApp();
    for (let attempt = 0; attempt < 3; attempt++) {
      await request(app).post('/login').send({ password: 'wrong' });
    }

    expect((await request(app).post('/login').send({ password: 'right' })).status).toBe(429);
  });

  it('counts every registration attempt, successful or not', async () => {
    const app = buildApp();

    expect((await request(app).post('/register')).status).toBe(201);
    expect((await request(app).post('/register')).status).toBe(201);
    expect((await request(app).post('/register')).status).toBe(429);
  });

  it('starts with clean counters for every application instance', async () => {
    const first = buildApp();
    for (let attempt = 0; attempt < 4; attempt++) {
      await request(first).post('/login').send({ password: 'wrong' });
    }

    const second = buildApp();

    expect((await request(second).post('/login').send({ password: 'wrong' })).status).toBe(401);
  });
});
