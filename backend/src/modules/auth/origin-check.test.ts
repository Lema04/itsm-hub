import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { buildTestConfig } from '../../test/config.js';
import { createLogger } from '../../shared/logger.js';
import { createOriginCheck } from './origin-check.js';

const APP_ORIGIN = 'https://app.example.com';

function buildApp() {
  const routes = express.Router();
  routes.post('/protected', createOriginCheck(APP_ORIGIN), (_req, res) => {
    res.json({ ok: true });
  });
  const config = buildTestConfig();
  return createApp({ config, logger: createLogger(config), routers: [routes] });
}

describe('createOriginCheck', () => {
  it('lets a request from the application origin through', async () => {
    const response = await request(buildApp()).post('/protected').set('Origin', APP_ORIGIN);

    expect(response.status).toBe(200);
  });

  it.each([
    ['another site', 'https://evil.example.com'],
    ['the same host with another scheme', 'http://app.example.com'],
    ['a subdomain', 'https://sub.app.example.com'],
    ['another port', 'https://app.example.com:8443'],
    ['an opaque origin', 'null'],
  ])('rejects a request from %s with 403', async (_label, origin) => {
    const response = await request(buildApp()).post('/protected').set('Origin', origin);

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: 'ORIGIN_NOT_ALLOWED' });
  });

  it('lets a request without Origin through (non-browser clients are not a CSRF risk)', async () => {
    const response = await request(buildApp()).post('/protected');

    expect(response.status).toBe(200);
  });
});
