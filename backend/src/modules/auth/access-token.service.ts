import { SignJWT, jwtVerify } from 'jose';
import type { Clock } from '../../shared/clock.js';

const ISSUER = 'itsm-hub';
const AUDIENCE = 'itsm-hub-api';
const ALGORITHM = 'HS256';

export interface AccessTokenOptions {
  readonly secret: string;
  readonly ttlMinutes: number;
  readonly clock: Clock;
}

export interface SignedAccessToken {
  readonly token: string;
  readonly expiresInSeconds: number;
}

/**
 * Short-lived JWT access tokens (ADR-029). The token only identifies the user (sub);
 * the role and the active flag are always read from the database (ADR-014).
 */
export class AccessTokenService {
  private readonly key: Uint8Array;

  constructor(private readonly options: AccessTokenOptions) {
    this.key = new TextEncoder().encode(options.secret);
  }

  async sign(userId: string): Promise<SignedAccessToken> {
    const issuedAt = Math.floor(this.options.clock().getTime() / 1000);
    const expiresInSeconds = this.options.ttlMinutes * 60;

    const token = await new SignJWT({})
      .setProtectedHeader({ alg: ALGORITHM })
      .setSubject(userId)
      .setIssuer(ISSUER)
      .setAudience(AUDIENCE)
      .setIssuedAt(issuedAt)
      .setExpirationTime(issuedAt + expiresInSeconds)
      .sign(this.key);

    return { token, expiresInSeconds };
  }

  /** Returns the user id, or undefined when the token is invalid, tampered or expired. */
  async verify(token: string): Promise<string | undefined> {
    try {
      const { payload } = await jwtVerify(token, this.key, {
        algorithms: [ALGORITHM],
        issuer: ISSUER,
        audience: AUDIENCE,
        currentDate: this.options.clock(),
      });
      return typeof payload.sub === 'string' && payload.sub !== '' ? payload.sub : undefined;
    } catch {
      return undefined;
    }
  }
}
