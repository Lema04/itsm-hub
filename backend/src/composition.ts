import type { Router } from 'express';
import type { Config } from './config/env.js';
import type { Database } from './db/client.js';
import { AccessTokenService } from './modules/auth/access-token.service.js';
import { AuthController } from './modules/auth/auth.controller.js';
import { createAuthMiddleware, type AuthMiddleware } from './modules/auth/auth.middleware.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { AuthService } from './modules/auth/auth.service.js';
import { createOriginCheck } from './modules/auth/origin-check.js';
import { PasswordHasher } from './modules/auth/password-hasher.js';
import {
  createAuthRateLimiters,
  DEFAULT_AUTH_RATE_LIMITS,
  type AuthRateLimits,
} from './modules/auth/rate-limiters.js';
import { RefreshTokenRepository } from './modules/auth/refresh-token.repository.js';
import { RefreshTokenService } from './modules/auth/refresh-token.service.js';
import { UsersRepository } from './modules/users/users.repository.js';
import { UsersService } from './modules/users/users.service.js';
import { systemClock, type Clock } from './shared/clock.js';

export interface ModulesOptions {
  readonly config: Config;
  readonly db: Database;
  readonly clock?: Clock;
  readonly hasher?: PasswordHasher;
  readonly rateLimits?: AuthRateLimits;
}

export interface Modules {
  /** Routers mounted under /api/v1. */
  readonly apiRouters: readonly Router[];
  readonly authMiddleware: AuthMiddleware;
  readonly users: UsersService;
  readonly hasher: PasswordHasher;
}

/** Wires the modules together (manual dependency injection). */
export function createModules({
  config,
  db,
  clock = systemClock,
  hasher = new PasswordHasher(),
  rateLimits = DEFAULT_AUTH_RATE_LIMITS,
}: ModulesOptions): Modules {
  const users = new UsersService(new UsersRepository(db));
  const accessTokens = new AccessTokenService({
    secret: config.jwtSecret,
    ttlMinutes: config.accessTokenTtlMinutes,
    clock,
  });
  const refreshTokens = new RefreshTokenService(
    new RefreshTokenRepository(db),
    { ttlDays: config.refreshTokenTtlDays, sessionMaxDays: config.refreshSessionMaxDays },
    clock,
  );

  const authService = new AuthService({ users, hasher, accessTokens, refreshTokens, clock });
  const authMiddleware = createAuthMiddleware({ accessTokens, users });
  const authRouter = createAuthRouter({
    controller: new AuthController(authService, config),
    middleware: authMiddleware,
    limiters: createAuthRateLimiters(rateLimits),
    originCheck: createOriginCheck(config.appOrigin),
  });

  return { apiRouters: [authRouter], authMiddleware, users, hasher };
}
