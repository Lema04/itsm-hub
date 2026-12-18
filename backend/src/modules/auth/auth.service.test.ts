import { describe, expect, it, vi } from 'vitest';
import { UnauthorizedError } from '../../shared/errors/app-error.js';
import type { User } from '../users/users.schema.js';
import type { UsersService } from '../users/users.service.js';
import type { AccessTokenService } from './access-token.service.js';
import { AuthService } from './auth.service.js';
import type { PasswordHasher } from './password-hasher.js';
import type { RefreshTokenService } from './refresh-token.service.js';

const user: User = {
  id: '0195f1c2-7d2a-7000-8000-000000000001',
  firstName: 'Ana',
  lastName: 'García',
  email: 'ana@example.com',
  passwordHash: '$argon2id$stored',
  role: 'REQUESTER',
  isActive: true,
  mustChangePassword: false,
  createdAt: new Date('2026-12-01T00:00:00Z'),
};

function setup(
  options: { found?: User | undefined; passwordMatches?: boolean; needsRehash?: boolean } = {},
) {
  const hasher = {
    hash: vi.fn(() => Promise.resolve('$argon2id$new')),
    verify: vi.fn(() => Promise.resolve(options.passwordMatches ?? true)),
    verifyDummy: vi.fn(() => Promise.resolve()),
    needsRehash: vi.fn(() => options.needsRehash ?? false),
  };
  const users = {
    findByEmail: vi.fn(() => Promise.resolve('found' in options ? options.found : user)),
    findById: vi.fn(() => Promise.resolve(user)),
    create: vi.fn(),
    upgradePasswordHash: vi.fn(() => Promise.resolve()),
    changePassword: vi.fn(() => Promise.resolve()),
  };
  const accessTokens = {
    sign: vi.fn(() => Promise.resolve({ token: 'jwt', expiresInSeconds: 900 })),
  };
  const refreshTokens = {
    startSession: vi.fn(() =>
      Promise.resolve({
        token: 'refresh',
        expiresAt: new Date('2026-12-21T00:00:00Z'),
        familyId: 'family',
      }),
    ),
  };
  const service = new AuthService({
    users: users as unknown as UsersService,
    hasher: hasher as unknown as PasswordHasher,
    accessTokens: accessTokens as unknown as AccessTokenService,
    refreshTokens: refreshTokens as unknown as RefreshTokenService,
    clock: () => new Date('2026-12-14T10:00:00Z'),
  });
  return { service, hasher, users, accessTokens, refreshTokens };
}

async function failureOf(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the call to fail.');
}

describe('AuthService.login', () => {
  it('spends the time of a hash verification when the email does not exist', async () => {
    const { service, hasher, refreshTokens } = setup({ found: undefined });

    const error = await failureOf(service.login('nobody@example.com', 'some password 123'));

    expect(error).toBeInstanceOf(UnauthorizedError);
    expect(error).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(hasher.verifyDummy).toHaveBeenCalledWith('some password 123');
    expect(hasher.verify).not.toHaveBeenCalled();
    expect(refreshTokens.startSession).not.toHaveBeenCalled();
  });

  it('verifies the password before looking at the account state, so a deactivated user costs the same', async () => {
    const { service, hasher, refreshTokens } = setup({ found: { ...user, isActive: false } });

    const error = await failureOf(service.login(user.email, 'right password 1234'));

    expect(error).toMatchObject({ code: 'INVALID_CREDENTIALS', status: 401 });
    expect(hasher.verify).toHaveBeenCalledOnce();
    expect(refreshTokens.startSession).not.toHaveBeenCalled();
  });

  it('answers the same error for a wrong password', async () => {
    const { service } = setup({ passwordMatches: false });

    expect(await failureOf(service.login(user.email, 'wrong password 123'))).toMatchObject({
      code: 'INVALID_CREDENTIALS',
      status: 401,
    });
  });

  it('opens a session and never exposes the password hash', async () => {
    const { service } = setup();

    const session = await service.login(user.email, 'right password 1234');

    expect(session).toMatchObject({
      accessToken: 'jwt',
      expiresInSeconds: 900,
      refresh: { token: 'refresh' },
    });
    expect(JSON.stringify(session)).not.toContain('argon2id');
  });

  it('rehashes the password only when the stored hash is weaker than the current parameters', async () => {
    const weak = setup({ needsRehash: true });
    await weak.service.login(user.email, 'right password 1234');
    expect(weak.users.upgradePasswordHash).toHaveBeenCalledWith(user.id, '$argon2id$new');

    const current = setup({ needsRehash: false });
    await current.service.login(user.email, 'right password 1234');
    expect(current.users.upgradePasswordHash).not.toHaveBeenCalled();
  });
});
