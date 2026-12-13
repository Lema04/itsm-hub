import { Writable } from 'node:stream';
import express, { Router } from 'express';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createApp } from './app.js';
import { loadConfig } from './config/env.js';
import { createHealthRouter, type ReadinessCheck } from './modules/health/health.routes.js';
import { NotFoundError } from './shared/errors/app-error.js';
import { createLogger } from './shared/logger.js';
import { parse } from './shared/validation/parse.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const config = loadConfig({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  DATABASE_URL: 'postgres://user:secret@localhost:5432/itsm_hub',
});

const testRoutes = Router();
testRoutes.get('/boom', () => {
  throw new Error('secret database password');
});
testRoutes.get('/boom-async', async () => {
  await Promise.resolve();
  throw new Error('secret async failure');
});
testRoutes.get('/missing', () => {
  throw new NotFoundError('Ticket 42 does not exist.');
});
testRoutes.get('/with-cookie', (_req, res) => {
  res.cookie('session', 'response-secret-cookie');
  res.json({ ok: true });
});
testRoutes.post('/echo', (req, res) => {
  res.json(parse(z.strictObject({ title: z.string().min(3) }), req.body));
});

function buildApp(readinessChecks: readonly ReadinessCheck[] = []) {
  const logger = createLogger(config);
  return createApp({ config, logger, readinessChecks, routers: [testRoutes] });
}

describe('health endpoints', () => {
  it('GET /health reports the process is alive', async () => {
    const response = await request(buildApp()).get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('GET /ready is ready when there are no checks', async () => {
    const response = await request(buildApp()).get('/ready');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ready', checks: {} });
  });

  it('GET /ready is 503 when a dependency is down, without leaking the reason', async () => {
    const failing: ReadinessCheck = {
      name: 'database',
      check: () => Promise.reject(new Error('connection refused: 10.0.0.5')),
    };
    const response = await request(buildApp([failing])).get('/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'unavailable', checks: { database: 'down' } });
    expect(response.text).not.toContain('10.0.0.5');
  });

  it('GET /ready treats a check that never answers as down', async () => {
    const hanging: ReadinessCheck = {
      name: 'slow',
      check: () => new Promise<void>(() => undefined),
    };
    const app = express().use(createHealthRouter({ readinessChecks: [hanging], timeoutMs: 20 }));

    const response = await request(app).get('/ready');

    expect(response.status).toBe(503);
    expect(response.body).toEqual({ status: 'unavailable', checks: { slow: 'down' } });
  });
});

describe('HTTP baseline', () => {
  it('sets security headers and hides the framework', async () => {
    const response = await request(buildApp()).get('/health');

    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('returns a server-generated request id', async () => {
    const response = await request(buildApp()).get('/health').set('X-Request-Id', 'client-chosen');

    expect(response.headers['x-request-id']).toMatch(UUID);
  });
});

describe('error responses (Problem Details)', () => {
  it('returns 404 for unknown routes', async () => {
    const response = await request(buildApp()).get('/nope');

    expect(response.status).toBe(404);
    expect(response.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(response.body).toMatchObject({
      type: 'urn:itsm-hub:problem:not-found',
      title: 'Resource not found',
      status: 404,
      code: 'NOT_FOUND',
    });
  });

  it('includes the request id of the failing request', async () => {
    const response = await request(buildApp()).get('/nope');

    expect(response.body).toHaveProperty('requestId', response.headers['x-request-id']);
  });

  it('renders application errors with their own detail', async () => {
    const response = await request(buildApp()).get('/missing');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({ detail: 'Ticket 42 does not exist.' });
  });

  it.each(['/boom', '/boom-async'])('hides unexpected errors from the client: %s', async (path) => {
    const response = await request(buildApp()).get(path);

    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({
      code: 'INTERNAL_ERROR',
      detail: 'An unexpected error occurred.',
    });
    expect(response.text).not.toContain('secret');
  });

  it('rejects invalid and unknown fields with a 400 listing each one', async () => {
    const response = await request(buildApp()).post('/echo').send({ title: 'ab', status: 'OPEN' });

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'VALIDATION_ERROR', status: 400 });
    expect(response.body).toHaveProperty('errors', [
      expect.objectContaining({ field: 'title' }),
      expect.objectContaining({ field: 'status', code: 'unrecognized_key' }),
    ]);
  });

  it('accepts valid input', async () => {
    const response = await request(buildApp()).post('/echo').send({ title: 'Printer is down' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ title: 'Printer is down' });
  });

  it('returns 400 for malformed JSON', async () => {
    const response = await request(buildApp())
      .post('/echo')
      .set('Content-Type', 'application/json')
      .send('{"title":');

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({ code: 'MALFORMED_JSON' });
  });

  it('returns 413 when the body exceeds the limit', async () => {
    const response = await request(buildApp())
      .post('/echo')
      .send({ title: 'x'.repeat(200 * 1024) });

    expect(response.status).toBe(413);
    expect(response.body).toMatchObject({ code: 'PAYLOAD_TOO_LARGE' });
  });
});

describe('request logging', () => {
  it('never writes credentials to the logs and tags each line with the request id', async () => {
    const chunks: string[] = [];
    const stream = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        chunks.push(chunk.toString());
        callback();
      },
    });
    const logger = createLogger({ nodeEnv: 'test', logLevel: 'info' }, stream);
    const app = createApp({ config, logger });

    const response = await request(app)
      .get('/health')
      .set('Authorization', 'Bearer super-secret-token')
      .set('Cookie', 'session=top-secret-cookie');

    await vi.waitFor(() => {
      expect(chunks.join('')).toContain('request completed');
    });

    const output = chunks.join('');
    expect(output).not.toContain('super-secret-token');
    expect(output).not.toContain('top-secret-cookie');
    expect(output).toContain('[REDACTED]');
    expect(output).toContain(String(response.headers['x-request-id']));
  });

  it('never writes cookies set by the server to the logs', async () => {
    const chunks: string[] = [];
    const stream = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        chunks.push(chunk.toString());
        callback();
      },
    });
    const logger = createLogger({ nodeEnv: 'test', logLevel: 'info' }, stream);
    const app = createApp({ config, logger, routers: [testRoutes] });

    const response = await request(app).get('/with-cookie');
    expect(response.headers['set-cookie']).toBeDefined();

    await vi.waitFor(() => {
      expect(chunks.join('')).toContain('request completed');
    });

    expect(chunks.join('')).not.toContain('response-secret-cookie');
  });
});
