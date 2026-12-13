import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildUser } from '../../test/integration/factories.js';
import { PG_ERROR, failureCode } from '../../test/integration/postgres.js';
import { createTestDatabase, type TestDatabase } from '../../test/integration/test-database.js';
import { users } from '../users/users.schema.js';
import { refreshTokens, type NewRefreshToken } from './refresh-tokens.schema.js';

let testDb: TestDatabase;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb.drop();
});

async function createUser(): Promise<string> {
  const [user] = await testDb.db.insert(users).values(buildUser()).returning({ id: users.id });
  if (!user) {
    throw new Error('The user was not created.');
  }
  return user.id;
}

function buildToken(userId: string, overrides: Partial<NewRefreshToken> = {}): NewRefreshToken {
  return {
    userId,
    tokenHash: `hash-${randomUUID()}`,
    familyId: randomUUID(),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    ...overrides,
  };
}

describe('refresh_tokens table', () => {
  it('stores a token with its defaults', async () => {
    const userId = await createUser();

    const [token] = await testDb.db.insert(refreshTokens).values(buildToken(userId)).returning();

    expect(token).toMatchObject({ userId, usedAt: null, revokedAt: null });
    expect(token?.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-/);
    expect(token?.createdAt).toBeInstanceOf(Date);
  });

  it('rejects a token for a user that does not exist', async () => {
    expect(
      await failureCode(testDb.db.insert(refreshTokens).values(buildToken(randomUUID()))),
    ).toBe(PG_ERROR.foreignKeyViolation);
  });

  it('rejects a repeated token hash', async () => {
    const userId = await createUser();
    const tokenHash = `hash-${randomUUID()}`;
    await testDb.db.insert(refreshTokens).values(buildToken(userId, { tokenHash }));

    expect(
      await failureCode(testDb.db.insert(refreshTokens).values(buildToken(userId, { tokenHash }))),
    ).toBe(PG_ERROR.uniqueViolation);
  });

  it('does not allow deleting a user that still has tokens', async () => {
    const userId = await createUser();
    await testDb.db.insert(refreshTokens).values(buildToken(userId));

    // ON DELETE RESTRICT raises restrict_violation (23001), not the foreign_key_violation of NO ACTION.
    expect(await failureCode(testDb.db.delete(users).where(eq(users.id, userId)))).toBe(
      PG_ERROR.restrictViolation,
    );
  });

  it('keeps several tokens of the same family for one user', async () => {
    const userId = await createUser();
    const familyId = randomUUID();
    await testDb.db
      .insert(refreshTokens)
      .values([buildToken(userId, { familyId }), buildToken(userId, { familyId })]);

    const family = await testDb.db
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.familyId, familyId));

    expect(family).toHaveLength(2);
  });
});
