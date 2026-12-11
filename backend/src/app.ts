import { randomUUID } from 'node:crypto';
import express, { type Express, type Router } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Config } from './config/env.js';
import { createHealthRouter, type ReadinessCheck } from './modules/health/health.routes.js';
import { createErrorHandler, notFoundHandler } from './shared/http/error-handler.js';

export interface AppDependencies {
  readonly config: Config;
  readonly logger: Logger;
  readonly readinessChecks?: readonly ReadinessCheck[];
  /** Extra routers mounted at the root before the 404 handler (module routers, test routes). */
  readonly routers?: readonly Router[];
}

/** Composition root: builds the Express app from its dependencies. */
export function createApp({
  logger,
  readinessChecks = [],
  routers = [],
}: AppDependencies): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(
    pinoHttp({
      logger,
      genReqId: (_req, res) => {
        const id = randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
      },
    }),
  );
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));

  app.use(createHealthRouter({ readinessChecks }));
  for (const router of routers) {
    app.use(router);
  }

  app.use(notFoundHandler);
  app.use(createErrorHandler());

  return app;
}
