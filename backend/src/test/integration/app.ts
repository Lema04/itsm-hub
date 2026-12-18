import { Router } from 'express';
import type { Express } from 'express';
import type { Writable } from 'node:stream';
import { createApp } from '../../app.js';
import { createModules, type Modules } from '../../composition.js';
import type { Config } from '../../config/env.js';
import type { Database } from '../../db/client.js';
import { PasswordHasher } from '../../modules/auth/password-hasher.js';
import type { AuthRateLimits } from '../../modules/auth/rate-limiters.js';
import { createLogger } from '../../shared/logger.js';
import { buildTestConfig } from '../config.js';

/** Small parameters keep the integration tests fast. The defaults are covered by unit tests. */
export const fastHasher = new PasswordHasher({ memoryKiB: 64, passes: 1, parallelism: 1 });

const generousLimits: AuthRateLimits = {
  login: { limit: 1_000, windowMs: 60_000 },
  register: { limit: 1_000, windowMs: 60_000 },
  refresh: { limit: 1_000, windowMs: 60_000 },
};

/** A mutable clock: tests move time forward to exercise expiration rules. */
export class TestClock {
  private current = new Date('2026-12-14T10:00:00Z');

  readonly now = (): Date => this.current;

  advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }

  advanceDays(days: number): void {
    this.advanceMinutes(days * 24 * 60);
  }

  reset(): void {
    this.current = new Date('2026-12-14T10:00:00Z');
  }
}

export interface TestAppOptions {
  readonly db: Database;
  readonly clock: TestClock;
  readonly config?: Record<string, string>;
  readonly rateLimits?: AuthRateLimits;
  readonly logStream?: Writable;
}

export interface TestApp {
  readonly app: Express;
  readonly modules: Modules;
  readonly config: Config;
}

/** The real application wired to a real database, plus one route that requires a session. */
export function createTestApp({
  db,
  clock,
  config: overrides,
  rateLimits,
  logStream,
}: TestAppOptions): TestApp {
  const config = buildTestConfig({
    DATABASE_URL: 'postgres://unused:unused@localhost:5432/unused',
    ...overrides,
  });
  const modules = createModules({
    config,
    db,
    clock: clock.now,
    hasher: fastHasher,
    rateLimits: rateLimits ?? generousLimits,
  });

  const protectedRoutes = Router();
  protectedRoutes.get('/protected', modules.authMiddleware.requireAuth, (_req, res) => {
    res.json({ ok: true });
  });

  const logger = logStream
    ? createLogger({ nodeEnv: 'test', logLevel: 'info' }, logStream)
    : createLogger(config);
  const app = createApp({ config, logger, apiRouters: [...modules.apiRouters, protectedRoutes] });

  return { app, modules, config };
}
