import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Executor } from '../../db/client.js';
import type { Clock } from '../../shared/clock.js';
import { UnauthorizedError } from '../../shared/errors/app-error.js';
import type { RefreshTokenRepository } from './refresh-token.repository.js';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface IssuedRefreshToken {
  /** The opaque token, to be sent to the client once. Only its hash is stored. */
  readonly token: string;
  readonly expiresAt: Date;
  readonly familyId: string;
}

export interface RefreshTokenPolicy {
  readonly ttlDays: number;
  readonly sessionMaxDays: number;
}

type RotationOutcome =
  | { readonly kind: 'rotated'; readonly userId: string; readonly issued: IssuedRefreshToken }
  | { readonly kind: 'reuse-detected' }
  | { readonly kind: 'invalid' };

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function invalidRefreshToken(): UnauthorizedError {
  return new UnauthorizedError(
    'INVALID_REFRESH_TOKEN',
    'The refresh token is invalid or has expired.',
  );
}

/** Opaque, rotating refresh tokens with reuse detection (ADR-005, ADR-029). */
export class RefreshTokenService {
  constructor(
    private readonly repository: RefreshTokenRepository,
    private readonly policy: RefreshTokenPolicy,
    private readonly clock: Clock,
  ) {}

  /** Starts a new session (a new token family) for a user. */
  async startSession(userId: string): Promise<IssuedRefreshToken> {
    const now = this.clock();
    return this.issue(userId, randomUUID(), this.expiry(now, now));
  }

  /**
   * Exchanges a valid token for a new one in the same family. Presenting a token that was already
   * used revokes the whole family, because it means that two parties hold the same token.
   */
  async rotate(token: string): Promise<{ userId: string; issued: IssuedRefreshToken }> {
    const now = this.clock();
    const tokenHash = hashRefreshToken(token);

    const outcome = await this.repository.transaction(async (tx): Promise<RotationOutcome> => {
      const consumed = await this.repository.consume(tokenHash, now, tx);

      if (consumed) {
        const startedAt =
          (await this.repository.sessionStartedAt(consumed.familyId, tx)) ?? consumed.createdAt;
        const expiresAt = this.expiry(now, startedAt);
        const issued = await this.issue(consumed.userId, consumed.familyId, expiresAt, tx);
        return { kind: 'rotated', userId: consumed.userId, issued };
      }

      const existing = await this.repository.findByHash(tokenHash, tx);
      if (existing?.usedAt) {
        await this.repository.revokeFamily(existing.familyId, now, tx);
        return { kind: 'reuse-detected' };
      }
      return { kind: 'invalid' };
    });

    // The revocation above must be committed, so the error is thrown once the transaction is over.
    if (outcome.kind !== 'rotated') {
      throw invalidRefreshToken();
    }
    return { userId: outcome.userId, issued: outcome.issued };
  }

  /** Revokes the whole session the token belongs to. Unknown tokens are ignored (idempotent). */
  async revokeSession(token: string): Promise<void> {
    const existing = await this.repository.findByHash(hashRefreshToken(token));
    if (existing) {
      await this.repository.revokeFamily(existing.familyId, this.clock());
    }
  }

  async revokeSessionById(familyId: string): Promise<void> {
    await this.repository.revokeFamily(familyId, this.clock());
  }

  async revokeAllForUser(userId: string): Promise<void> {
    await this.repository.revokeAllForUser(userId, this.clock());
  }

  /** Sliding expiry (ttl) capped by the absolute lifetime of the session. */
  private expiry(now: Date, sessionStartedAt: Date): Date {
    const sliding = now.getTime() + this.policy.ttlDays * DAY_MS;
    const cap = sessionStartedAt.getTime() + this.policy.sessionMaxDays * DAY_MS;
    return new Date(Math.min(sliding, cap));
  }

  private async issue(
    userId: string,
    familyId: string,
    expiresAt: Date,
    executor?: Executor,
  ): Promise<IssuedRefreshToken> {
    const token = randomBytes(32).toString('base64url');
    await this.repository.insert(
      { userId, familyId, tokenHash: hashRefreshToken(token), expiresAt, createdAt: this.clock() },
      executor,
    );
    return { token, expiresAt, familyId };
  }
}
