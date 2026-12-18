import { Router, type RequestHandler } from 'express';
import type { AuthController } from './auth.controller.js';
import type { AuthMiddleware } from './auth.middleware.js';
import type { AuthRateLimiters } from './rate-limiters.js';

export interface AuthRouterDependencies {
  readonly controller: AuthController;
  readonly middleware: AuthMiddleware;
  readonly limiters: AuthRateLimiters;
  readonly originCheck: RequestHandler;
}

const noStore: RequestHandler = (_request, response, next) => {
  response.set('Cache-Control', 'no-store');
  next();
};

/** Mounted under /api/v1. */
export function createAuthRouter({
  controller,
  middleware,
  limiters,
  originCheck,
}: AuthRouterDependencies): Router {
  const router = Router();

  router.use('/auth', noStore);
  router.post('/auth/register', limiters.register, controller.register);
  router.post('/auth/login', limiters.login, controller.login);
  router.post('/auth/refresh', originCheck, limiters.refresh, controller.refresh);
  router.post('/auth/logout', originCheck, controller.logout);
  router.get('/auth/me', middleware.requireAuthAllowingPasswordChange, controller.me);
  router.post(
    '/auth/change-password',
    middleware.requireAuthAllowingPasswordChange,
    controller.changePassword,
  );

  return router;
}
