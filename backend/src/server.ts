import { createApp } from './app.js';
import { createModules } from './composition.js';
import { ConfigError, loadConfig } from './config/env.js';
import { createDatabase } from './db/client.js';
import { createDatabaseReadinessCheck } from './db/readiness.js';
import { createShutdownHandler } from './shared/http/graceful-shutdown.js';
import { createLogger } from './shared/logger.js';

function main(): void {
  const config = loadConfig();
  const logger = createLogger(config);
  const database = createDatabase(config, logger);
  const modules = createModules({ config, db: database.db });
  const app = createApp({
    config,
    logger,
    readinessChecks: [createDatabaseReadinessCheck(database.pool)],
    apiRouters: modules.apiRouters,
  });

  const server = app.listen(config.port, () => {
    logger.info({ port: config.port, env: config.nodeEnv }, 'Server listening');
  });

  const shutdown = createShutdownHandler({
    server,
    logger,
    cleanup: database.close,
    exit: (code) => {
      process.exit(code);
    },
  });
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
}

try {
  main();
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}
