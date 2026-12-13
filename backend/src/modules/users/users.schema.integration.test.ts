import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PG_ERROR, failureCode } from '../../test/integration/postgres.js';
import { buildUser } from '../../test/integration/factories.js';
import { createTestDatabase, type TestDatabase } from '../../test/integration/test-database.js';
import { users } from './users.schema.js';

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb.drop();
});

describe('users table', () => {
  it('applies the defaults and generates a UUIDv7 id', async () => {
    const [user] = await testDb.db.insert(users).values(buildUser()).returning();

    expect(user).toMatchObject({ isActive: true, mustChangePassword: false });
    expect(user?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/);
    expect(user?.createdAt).toBeInstanceOf(Date);
  });

  it('stores a normalized email and reads it back', async () => {
    const email = 'ana.garcia@example.com';
    await testDb.db.insert(users).values(buildUser({ email }));

    const [found] = await testDb.db.select().from(users).where(eq(users.email, email));

    expect(found?.email).toBe(email);
  });

  it('rejects a duplicated email', async () => {
    const email = 'duplicated@example.com';
    await testDb.db.insert(users).values(buildUser({ email }));

    expect(await failureCode(testDb.db.insert(users).values(buildUser({ email })))).toBe(
      PG_ERROR.uniqueViolation,
    );
  });

  it.each(['Ana@Example.com', ' ana@example.com', 'ana@example.com ', 'ANA@EXAMPLE.COM'])(
    'rejects an email that is not trimmed and in lower case: "%s"',
    async (email) => {
      expect(await failureCode(testDb.db.insert(users).values(buildUser({ email })))).toBe(
        PG_ERROR.checkViolation,
      );
    },
  );

  it('does not let the same address exist twice with different capitalization', async () => {
    await testDb.db.insert(users).values(buildUser({ email: 'case@example.com' }));

    expect(
      await failureCode(testDb.db.insert(users).values(buildUser({ email: 'Case@Example.com' }))),
    ).toBe(PG_ERROR.checkViolation);
  });

  it('rejects an unknown role', async () => {
    expect(
      await failureCode(
        testDb.db.execute(
          sql`INSERT INTO users (first_name, last_name, email, password_hash, role)
              VALUES ('A', 'B', 'role@example.com', 'x', 'SUPERUSER')`,
        ),
      ),
    ).toBe(PG_ERROR.invalidTextRepresentation);
  });

  it.each(['first_name', 'last_name', 'email', 'password_hash', 'role'])(
    'requires %s',
    async (column) => {
      const values: Record<string, string> = {
        first_name: 'Ana',
        last_name: 'García',
        email: `required.${column}@example.com`,
        password_hash: 'x',
        role: 'REQUESTER',
      };
      const columns = Object.keys(values).filter((name) => name !== column);
      const insert = sql`INSERT INTO users (${sql.raw(columns.join(', '))})
        VALUES (${sql.join(
          columns.map((name) => sql`${values[name] ?? ''}`),
          sql`, `,
        )})`;

      expect(await failureCode(testDb.db.execute(insert))).toBe(PG_ERROR.notNullViolation);
    },
  );

  it.each(['REQUESTER', 'TECHNICIAN', 'ADMIN'] as const)('accepts the %s role', async (role) => {
    const [user] = await testDb.db.insert(users).values(buildUser({ role })).returning();

    expect(user?.role).toBe(role);
  });
});
