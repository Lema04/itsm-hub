import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { createDatabaseFromPool } from '../../db/client.js';
import { runMigrations } from '../../db/migrations.js';
import { POSTGRES_IMAGE, TEMPLATE_DATABASE, withDatabase } from './postgres.js';

declare module 'vitest' {
  export interface ProvidedContext {
    /** Connection URL of a server where test databases can be created. */
    adminDatabaseUrl: string;
  }
}

async function withAdminClient(
  url: string,
  work: (client: pg.Client) => Promise<void>,
): Promise<void> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await work(client);
  } finally {
    await client.end();
  }
}

/**
 * Runs once per integration test run: starts PostgreSQL (Testcontainers, or the server in
 * TEST_DATABASE_URL when it is set) and builds a migrated template database (ADR-028).
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  let container: StartedPostgreSqlContainer | undefined;
  let adminUrl = process.env.TEST_DATABASE_URL;

  if (adminUrl === undefined || adminUrl === '') {
    container = await new PostgreSqlContainer(POSTGRES_IMAGE).start();
    adminUrl = container.getConnectionUri();
  }

  await withAdminClient(adminUrl, async (client) => {
    await client.query(`DROP DATABASE IF EXISTS ${TEMPLATE_DATABASE} WITH (FORCE)`);
    await client.query(`CREATE DATABASE ${TEMPLATE_DATABASE}`);
  });

  const pool = new pg.Pool({ connectionString: withDatabase(adminUrl, TEMPLATE_DATABASE), max: 1 });
  try {
    await runMigrations(createDatabaseFromPool(pool));
  } finally {
    // A database cannot be used as a template while it has open connections.
    await pool.end();
  }

  project.provide('adminDatabaseUrl', adminUrl);
  const url = adminUrl;

  return async () => {
    if (container) {
      await container.stop();
      return;
    }
    await withAdminClient(url, async (client) => {
      await client.query(`DROP DATABASE IF EXISTS ${TEMPLATE_DATABASE} WITH (FORCE)`);
    });
  };
}
