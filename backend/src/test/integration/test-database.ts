import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { inject } from 'vitest';
import { createDatabaseFromPool, type Database } from '../../db/client.js';
import { TEMPLATE_DATABASE, withDatabase } from './postgres.js';

export interface TestDatabase {
  readonly db: Database;
  readonly pool: pg.Pool;
  readonly url: string;
  /** Closes the connections and drops the database. Safe to call after pool.end(). */
  readonly drop: () => Promise<void>;
}

async function withAdminClient(work: (client: pg.Client) => Promise<void>): Promise<void> {
  const client = new pg.Client({ connectionString: inject('adminDatabaseUrl') });
  await client.connect();
  try {
    await work(client);
  } finally {
    await client.end();
  }
}

/**
 * Creates an isolated, fully migrated database for one test file by cloning the template.
 * Call it in beforeAll and call drop() in afterAll.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const name = `itsm_test_${randomUUID().replaceAll('-', '')}`;

  await withAdminClient(async (client) => {
    await client.query(`CREATE DATABASE ${name} TEMPLATE ${TEMPLATE_DATABASE}`);
  });

  const url = withDatabase(inject('adminDatabaseUrl'), name);
  const pool = new pg.Pool({ connectionString: url, max: 5 });

  return {
    db: createDatabaseFromPool(pool),
    pool,
    url,
    drop: async () => {
      await pool.end().catch(() => undefined);
      await withAdminClient(async (client) => {
        await client.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
      });
    },
  };
}
