import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PG_ERROR, failureCode } from '../test/integration/postgres.js';
import { createTestDatabase, type TestDatabase } from '../test/integration/test-database.js';
import { runMigrations } from './migrations.js';

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb.drop();
});

async function names(query: ReturnType<typeof sql>): Promise<string[]> {
  const result = await testDb.db.execute<{ name: string }>(query);
  return result.rows.map((row) => row.name).sort();
}

describe('database migrations', () => {
  it('create the application tables', async () => {
    const tables = await names(
      sql`SELECT table_name AS name FROM information_schema.tables WHERE table_schema = 'public'`,
    );

    expect(tables).toEqual(['refresh_tokens', 'users']);
  });

  it('create the user_role enum with the three roles', async () => {
    const roles = await testDb.db.execute<{ label: string }>(
      sql`SELECT enumlabel AS label FROM pg_enum e JOIN pg_type t ON t.oid = e.enumtypid
          WHERE t.typname = 'user_role' ORDER BY e.enumsortorder`,
    );

    expect(roles.rows.map((row) => row.label)).toEqual(['REQUESTER', 'TECHNICIAN', 'ADMIN']);
  });

  it('create the expected indexes', async () => {
    const indexes = await names(
      sql`SELECT indexname AS name FROM pg_indexes WHERE schemaname = 'public'`,
    );

    expect(indexes).toEqual(
      expect.arrayContaining([
        'refresh_tokens_family_id_idx',
        'refresh_tokens_token_hash_unique',
        'refresh_tokens_user_id_idx',
        'users_email_unique',
      ]),
    );
  });

  it('can be applied again without errors or duplicated work', async () => {
    const countMigrations = async () => {
      const result = await testDb.db.execute<{ total: string }>(
        sql`SELECT count(*)::text AS total FROM drizzle.__drizzle_migrations`,
      );
      return result.rows[0]?.total;
    };
    const before = await countMigrations();

    await expect(runMigrations(testDb.db)).resolves.toBeUndefined();

    expect(await countMigrations()).toBe(before);
  });

  it('generate time-ordered UUIDv7 identifiers (PostgreSQL 18 uuidv7())', async () => {
    const result = await testDb.db.execute<{ id: string }>(sql`SELECT uuidv7()::text AS id`);
    const id = result.rows[0]?.id ?? '';

    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('are applied on a database that was cloned from the template, isolated from the others', async () => {
    const other = await createTestDatabase();
    try {
      await other.db.execute(
        sql`INSERT INTO users (first_name, last_name, email, password_hash, role)
            VALUES ('Solo', 'Aquí', 'solo@example.com', 'x', 'ADMIN')`,
      );

      const mine = await testDb.db.execute(
        sql`SELECT 1 FROM users WHERE email = 'solo@example.com'`,
      );
      expect(mine.rows).toHaveLength(0);
    } finally {
      await other.drop();
    }
  });

  it('reject statements that need a database constraint (sanity check of the harness)', async () => {
    const code = await failureCode(
      testDb.db.execute(sql`INSERT INTO users (email) VALUES ('x@example.com')`),
    );

    expect(code).toBe(PG_ERROR.notNullViolation);
  });
});
