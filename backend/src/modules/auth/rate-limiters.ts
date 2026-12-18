import type { RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import { TooManyRequestsError } from '../../shared/errors/app-error.js';

export interface RateLimitSetting {
  readonly limit: number;
  readonly windowMs: number;
}

export interface AuthRateLimits {
  readonly login: RateLimitSetting;
  readonly register: RateLimitSetting;
  readonly refresh: RateLimitSetting;
}

const MINUTE = 60 * 1000;

export const DEFAULT_AUTH_RATE_LIMITS: AuthRateLimits = {
  login: { limit: 5, windowMs: 15 * MINUTE },
  register: { limit: 10, windowMs: 60 * MINUTE },
  refresh: { limit: 30, windowMs: 15 * MINUTE },
};

export interface AuthRateLimiters {
  readonly login: RequestHandler;
  readonly register: RequestHandler;
  readonly refresh: RequestHandler;
}

function limiter(
  setting: RateLimitSetting,
  options: { countSuccessfulRequests: boolean },
): RequestHandler {
  return rateLimit({
    limit: setting.limit,
    windowMs: setting.windowMs,
    standardHeaders: 'draft-6',
    legacyHeaders: false,
    skipSuccessfulRequests: !options.countSuccessfulRequests,
    // The counters live in memory: they reset on restart and are not shared between instances.
    handler: (_request, response, next, limitOptions) => {
      // The library has already computed Retry-After before calling this handler.
      const header = Number(response.getHeader('Retry-After'));
      const retryAfterSeconds =
        Number.isFinite(header) && header > 0 ? header : Math.ceil(limitOptions.windowMs / 1000);
      next(new TooManyRequestsError(retryAfterSeconds));
    },
  });
}

/** Each call creates independent counters, so every application instance (and test) starts clean. */
export function createAuthRateLimiters(
  limits: AuthRateLimits = DEFAULT_AUTH_RATE_LIMITS,
): AuthRateLimiters {
  return {
    // Only failed attempts count toward the login limit.
    login: limiter(limits.login, { countSuccessfulRequests: false }),
    register: limiter(limits.register, { countSuccessfulRequests: true }),
    refresh: limiter(limits.refresh, { countSuccessfulRequests: true }),
  };
}
