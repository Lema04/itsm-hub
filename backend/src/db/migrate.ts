// Command line entry point: `pnpm db:migrate`.
// Migrations are applied explicitly, never when the application starts (ADR-028).
import { ConfigError, loadConfig } from '../config/env.js';
import { createLogger } from '../shared/logger.js';
import { createDatabase } from './client.js';
import { runMigrations } from './migrations.js';

async function main(): Promise<void> {
  const config = loadConfig();
  const logger = createLogger(config);
  const { db, close } = createDatabase(config, logger);

  try {
    logger.info('Applying database migrations');
    await runMigrations(db);
    logger.info('Database migrations applied');
  } finally {
    await close();
  }
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError) {
    console.error(error.message);
  } else {
    console.error('Migration failed:', error);
  }
  process.exit(1);
});
