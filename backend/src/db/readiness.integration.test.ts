import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { loadConfig } from '../config/env.js';
import { createLogger } from '../shared/logger.js';
import { createTestDatabase, type TestDatabase } from '../test/integration/test-database.js';
import { createDatabaseReadinessCheck } from './readiness.js';

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb.drop();
});

describe('database readiness', () => {
  it('the check passes against a live database', async () => {
    await expect(createDatabaseReadinessCheck(testDb.pool).check()).resolves.toBeUndefined();
  });

  it('/ready reports the database as up, then as down once its connections are gone', async () => {
    const config = loadConfig({ NODE_ENV: 'test', LOG_LEVEL: 'silent', DATABASE_URL: testDb.url });
    const app = createApp({
      config,
      logger: createLogger(config),
      readinessChecks: [createDatabaseReadinessCheck(testDb.pool)],
    });

    const up = await request(app).get('/ready');
    expect(up.status).toBe(200);
    expect(up.body).toEqual({ status: 'ready', checks: { database: 'up' } });

    await testDb.pool.end();

    const down = await request(app).get('/ready');
    expect(down.status).toBe(503);
    expect(down.body).toEqual({ status: 'unavailable', checks: { database: 'down' } });
  });
});
