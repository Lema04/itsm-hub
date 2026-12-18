import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { Logger } from 'pino';
import pg from 'pg';
import type { Config } from '../config/env.js';
import * as schema from './schema.js';

export type Database = NodePgDatabase<typeof schema>;

/** A database handle or the transaction handle received by db.transaction(). */
export type Executor = Database | Parameters<Parameters<Database['transaction']>[0]>[0];

export interface DatabaseConnection {
  readonly db: Database;
  readonly pool: pg.Pool;
  /** Closes every connection. Call it once, during shutdown. */
  readonly close: () => Promise<void>;
}

export function createDatabaseFromPool(pool: pg.Pool): Database {
  return drizzle(pool, { schema, casing: 'snake_case' });
}

export function createDatabase(
  config: Pick<Config, 'databaseUrl' | 'databasePoolMax'>,
  logger?: Pick<Logger, 'error'>,
): DatabaseConnection {
  const pool = new pg.Pool({
    connectionString: config.databaseUrl,
    max: config.databasePoolMax,
  });

  // An idle client can emit an error (for example when the server restarts).
  // Without a listener, Node.js would crash the whole process.
  pool.on('error', (error) => {
    logger?.error({ err: error }, 'Unexpected error on an idle database client');
  });

  return {
    db: createDatabaseFromPool(pool),
    pool,
    close: () => pool.end(),
  };
}
