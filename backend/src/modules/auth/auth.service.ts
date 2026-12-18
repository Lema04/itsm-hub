import type { Clock } from '../../shared/clock.js';
import { UnauthorizedError, UnprocessableError } from '../../shared/errors/app-error.js';
import type { User } from '../users/users.schema.js';
import { toPublicUser, type PublicUser, type UsersService } from '../users/users.service.js';
import type { AccessTokenService } from './access-token.service.js';
import type { PasswordHasher } from './password-hasher.js';
import type { IssuedRefreshToken, RefreshTokenService } from './refresh-token.service.js';

export interface SessionTokens {
  readonly accessToken: string;
  readonly expiresInSeconds: number;
  readonly refresh: IssuedRefreshToken;
}

export interface AuthenticatedSession extends SessionTokens {
  readonly user: PublicUser;
}

export interface RegisterInput {
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly password: string;
}

export interface AuthServiceDependencies {
  readonly users: UsersService;
  readonly hasher: PasswordHasher;
  readonly accessTokens: AccessTokenService;
  readonly refreshTokens: RefreshTokenService;
  readonly clock: Clock;
}

function invalidCredentials(): UnauthorizedError {
  return new UnauthorizedError('INVALID_CREDENTIALS', 'The email or the password is incorrect.');
}

export class AuthService {
  constructor(private readonly deps: AuthServiceDependencies) {}

  /** Public registration always creates a requester: the role is never chosen by the caller. */
  async register(input: RegisterInput): Promise<PublicUser> {
    const user = await this.deps.users.create({
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      passwordHash: await this.deps.hasher.hash(input.password),
      role: 'REQUESTER',
    });
    return toPublicUser(user);
  }

  /**
   * Every failure answers the same error, and the time spent is similar whether or not the account
   * exists, so the response does not reveal which emails are registered.
   */
  async login(email: string, password: string): Promise<AuthenticatedSession> {
    const user = await this.deps.users.findByEmail(email);

    if (!user) {
      await this.deps.hasher.verifyDummy(password);
      throw invalidCredentials();
    }

    const passwordMatches = await this.deps.hasher.verify(password, user.passwordHash);
    if (!passwordMatches || !user.isActive) {
      throw invalidCredentials();
    }

    if (this.deps.hasher.needsRehash(user.passwordHash)) {
      await this.deps.users.upgradePasswordHash(user.id, await this.deps.hasher.hash(password));
    }

    return { ...(await this.openSession(user.id)), user: toPublicUser(user) };
  }

  async refresh(refreshToken: string | undefined): Promise<SessionTokens> {
    if (refreshToken === undefined) {
      throw new UnauthorizedError('INVALID_REFRESH_TOKEN', 'The refresh token is missing.');
    }

    const { userId, issued } = await this.deps.refreshTokens.rotate(refreshToken);

    const user = await this.deps.users.findById(userId);
    if (!user?.isActive) {
      await this.deps.refreshTokens.revokeSessionById(issued.familyId);
      throw new UnauthorizedError(
        'INVALID_REFRESH_TOKEN',
        'The refresh token is invalid or has expired.',
      );
    }

    const access = await this.deps.accessTokens.sign(userId);
    return {
      accessToken: access.token,
      expiresInSeconds: access.expiresInSeconds,
      refresh: issued,
    };
  }

  async logout(refreshToken: string | undefined): Promise<void> {
    if (refreshToken !== undefined) {
      await this.deps.refreshTokens.revokeSession(refreshToken);
    }
  }

  /**
   * Changing the password ends every session, including this one, and opens a fresh session so
   * the user stays signed in on the device that made the change.
   */
  async changePassword(
    user: User,
    currentPassword: string,
    newPassword: string,
  ): Promise<AuthenticatedSession> {
    if (!(await this.deps.hasher.verify(currentPassword, user.passwordHash))) {
      throw new UnprocessableError(
        'INVALID_CURRENT_PASSWORD',
        'Invalid current password',
        'The current password is incorrect.',
      );
    }
    if (newPassword === currentPassword) {
      throw new UnprocessableError(
        'PASSWORD_UNCHANGED',
        'Password unchanged',
        'The new password must be different from the current one.',
      );
    }

    await this.deps.users.changePassword(user.id, await this.deps.hasher.hash(newPassword));
    await this.deps.refreshTokens.revokeAllForUser(user.id);

    const updated = await this.deps.users.findById(user.id);
    return { ...(await this.openSession(user.id)), user: toPublicUser(updated ?? user) };
  }

  private async openSession(userId: string): Promise<SessionTokens> {
    const access = await this.deps.accessTokens.sign(userId);
    const refresh = await this.deps.refreshTokens.startSession(userId);
    return { accessToken: access.token, expiresInSeconds: access.expiresInSeconds, refresh };
  }
}
