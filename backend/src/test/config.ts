import { loadConfig, type Config } from '../config/env.js';

/** A complete, valid environment for tests. Override only what the test cares about. */
export function testEnv(overrides: Record<string, string> = {}): Record<string, string> {
  return {
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: 'postgres://user:secret@localhost:5432/itsm_hub',
    JWT_SECRET: 'test-secret-with-at-least-thirty-two-characters',
    APP_ORIGIN: 'http://localhost:5173',
    ...overrides,
  };
}

export function buildTestConfig(overrides: Record<string, string> = {}): Config {
  return loadConfig(testEnv(overrides));
}
