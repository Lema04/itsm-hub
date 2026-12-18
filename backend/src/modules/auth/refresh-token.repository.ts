import { and, asc, eq, gt, isNull } from 'drizzle-orm';
import type { Database, Executor } from '../../db/client.js';
import { refreshTokens, type NewRefreshToken, type RefreshToken } from './refresh-tokens.schema.js';

export class RefreshTokenRepository {
  constructor(private readonly db: Database) {}

  transaction<T>(work: (tx: Executor) => Promise<T>): Promise<T> {
    return this.db.transaction(work);
  }

  async insert(values: NewRefreshToken, executor: Executor = this.db): Promise<RefreshToken> {
    const [row] = await executor.insert(refreshTokens).values(values).returning();
    if (!row) {
      throw new Error('The refresh token was not stored.');
    }
    return row;
  }

  /**
   * Marks a token as used. The conditions live in the UPDATE, so two concurrent requests with the
   * same token cannot both succeed: only one of them gets the row back.
   */
  async consume(
    tokenHash: string,
    now: Date,
    executor: Executor = this.db,
  ): Promise<RefreshToken | undefined> {
    const [row] = await executor
      .update(refreshTokens)
      .set({ usedAt: now })
      .where(
        and(
          eq(refreshTokens.tokenHash, tokenHash),
          isNull(refreshTokens.usedAt),
          isNull(refreshTokens.revokedAt),
          gt(refreshTokens.expiresAt, now),
        ),
      )
      .returning();
    return row;
  }

  async findByHash(
    tokenHash: string,
    executor: Executor = this.db,
  ): Promise<RefreshToken | undefined> {
    const [row] = await executor
      .select()
      .from(refreshTokens)
      .where(eq(refreshTokens.tokenHash, tokenHash))
      .limit(1);
    return row;
  }

  /** When the session (token family) started: the creation time of its first token. */
  async sessionStartedAt(
    familyId: string,
    executor: Executor = this.db,
  ): Promise<Date | undefined> {
    const [row] = await executor
      .select({ createdAt: refreshTokens.createdAt })
      .from(refreshTokens)
      .where(eq(refreshTokens.familyId, familyId))
      .orderBy(asc(refreshTokens.createdAt))
      .limit(1);
    return row?.createdAt;
  }

  async revokeFamily(familyId: string, now: Date, executor: Executor = this.db): Promise<void> {
    await executor
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(and(eq(refreshTokens.familyId, familyId), isNull(refreshTokens.revokedAt)));
  }

  async revokeAllForUser(userId: string, now: Date, executor: Executor = this.db): Promise<void> {
    await executor
      .update(refreshTokens)
      .set({ revokedAt: now })
      .where(and(eq(refreshTokens.userId, userId), isNull(refreshTokens.revokedAt)));
  }
}
