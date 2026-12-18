import { createHash, randomUUID } from 'node:crypto';
import { Writable } from 'node:stream';
import { asc, eq } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestApp, fastHasher, TestClock, type TestApp } from '../../test/integration/app.js';
import { createTestDatabase, type TestDatabase } from '../../test/integration/test-database.js';
import { PasswordHasher } from './password-hasher.js';
import { refreshTokens } from './refresh-tokens.schema.js';
import { users } from '../users/users.schema.js';

const PASSWORD = 'correct horse battery staple';
const APP_ORIGIN = 'http://localhost:5173';

let testDb: TestDatabase;
const clock = new TestClock();
let sequence = 0;

beforeAll(async () => {
  testDb = await createTestDatabase();
});

afterAll(async () => {
  await testDb.drop();
});

beforeEach(() => {
  clock.reset();
});

function build(options: Partial<Parameters<typeof createTestApp>[0]> = {}): TestApp {
  return createTestApp({ db: testDb.db, clock, ...options });
}

function uniqueEmail(): string {
  sequence += 1;
  return `user${sequence.toString()}.${randomUUID().slice(0, 8)}@example.com`;
}

function cookieValue(response: request.Response, name = 'refresh_token'): string | undefined {
  const header = response.headers['set-cookie'] as string[] | string | undefined;
  const cookies = Array.isArray(header) ? header : header ? [header] : [];
  const cookie = cookies.find((entry) => entry.startsWith(`${name}=`));
  return cookie?.split(';')[0]?.slice(name.length + 1);
}

function setCookieHeader(response: request.Response): string {
  const header = response.headers['set-cookie'] as string[] | string | undefined;
  return (Array.isArray(header) ? header : [header ?? '']).join('\n');
}

async function register(app: TestApp, overrides: Record<string, unknown> = {}) {
  const email = typeof overrides.email === 'string' ? overrides.email : uniqueEmail();
  const body = { firstName: 'Ana', lastName: 'García', password: PASSWORD, ...overrides, email };
  const response = await request(app.app).post('/api/v1/auth/register').send(body);
  return { response, email };
}

async function login(app: TestApp, email: string, password = PASSWORD) {
  return request(app.app).post('/api/v1/auth/login').send({ email, password });
}

async function registerAndLogin(app: TestApp) {
  const { email } = await register(app);
  const response = await login(app, email);
  const body = response.body as { accessToken: string; user: { id: string } };
  return {
    email,
    userId: body.user.id,
    accessToken: body.accessToken,
    refreshToken: cookieValue(response) ?? '',
    response,
  };
}

function refresh(app: TestApp, refreshToken: string | undefined, origin?: string) {
  const call = request(app.app).post('/api/v1/auth/refresh');
  if (refreshToken !== undefined) {
    void call.set('Cookie', `refresh_token=${refreshToken}`);
  }
  if (origin !== undefined) {
    void call.set('Origin', origin);
  }
  return call;
}

async function tokenRows(familyId: string) {
  return testDb.db
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.familyId, familyId))
    .orderBy(asc(refreshTokens.createdAt));
}

async function rowFor(token: string) {
  const hash = createHash('sha256').update(token).digest('hex');
  const [row] = await testDb.db
    .select()
    .from(refreshTokens)
    .where(eq(refreshTokens.tokenHash, hash));
  return row;
}

describe('POST /api/v1/auth/register (AUTH-1)', () => {
  it('creates a requester and never returns the password hash', async () => {
    const app = build();
    const { response, email } = await register(app);

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      user: expect.objectContaining({
        email,
        role: 'REQUESTER',
        mustChangePassword: false,
      }) as unknown,
    });
    expect(JSON.stringify(response.body)).not.toMatch(/argon2|passwordHash|password_hash/);
  });

  it('stores the password as an Argon2id hash, never in plain text', async () => {
    const { email } = await register(build());

    const [stored] = await testDb.db.select().from(users).where(eq(users.email, email));

    expect(stored?.role).toBe('REQUESTER');
    expect(stored?.passwordHash).toMatch(/^\$argon2id\$v=19\$/);
    expect(stored?.passwordHash).not.toContain(PASSWORD);
  });

  it('does not sign the user in', async () => {
    const { response } = await register(build());

    expect(response.headers['set-cookie']).toBeUndefined();
    expect(response.body).not.toHaveProperty('accessToken');
  });

  it('normalizes the email: trimmed and in lower case', async () => {
    const raw = `  Ana.${randomUUID().slice(0, 8)}@Example.COM  `;
    const { response } = await register(build(), { email: raw });

    expect(response.status).toBe(201);
    expect((response.body as { user: { email: string } }).user.email).toBe(
      raw.trim().toLowerCase(),
    );
  });

  it('answers 409 for an email that is already registered', async () => {
    const app = build();
    const { email } = await register(app);

    const duplicate = await register(app, { email });

    expect(duplicate.response.status).toBe(409);
    expect(duplicate.response.body).toMatchObject({
      code: 'EMAIL_ALREADY_REGISTERED',
      status: 409,
    });
  });

  it('treats the same address with another capitalization as already registered', async () => {
    const app = build();
    const { email } = await register(app);

    const duplicate = await register(app, { email: email.toUpperCase() });

    expect(duplicate.response.status).toBe(409);
  });

  it('lets exactly one of two simultaneous registrations with the same email succeed', async () => {
    const app = build();
    const email = uniqueEmail();

    const results = await Promise.all([register(app, { email }), register(app, { email })]);

    expect(results.map(({ response }) => response.status).sort()).toEqual([201, 409]);
  });

  it('answers 400 for a password shorter than 12 characters', async () => {
    const { response } = await register(build(), { password: 'short-pass1' });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('errors', [
      expect.objectContaining({ field: 'password' }),
    ]);
  });

  it('answers 400 for a password longer than 128 characters', async () => {
    const { response } = await register(build(), { password: 'x'.repeat(129) });

    expect(response.status).toBe(400);
  });

  it('accepts a password of exactly 12 and exactly 128 characters', async () => {
    const app = build();

    expect((await register(app, { password: 'x'.repeat(12) })).response.status).toBe(201);
    expect((await register(app, { password: 'x'.repeat(128) })).response.status).toBe(201);
  });

  it('does not let the caller choose the role', async () => {
    const app = build();
    const email = uniqueEmail();

    const { response } = await register(app, { email, role: 'ADMIN' });

    expect(response.status).toBe(400);
    expect(response.body).toHaveProperty('errors', [
      expect.objectContaining({ field: 'role', code: 'unrecognized_key' }),
    ]);
    expect(await testDb.db.select().from(users).where(eq(users.email, email))).toHaveLength(0);
  });

  it.each([
    ['isActive', false],
    ['mustChangePassword', true],
    ['id', randomUUID()],
  ])('rejects the unknown field %s', async (field, value) => {
    const { response } = await register(build(), { [field]: value });

    expect(response.status).toBe(400);
  });

  it.each([
    ['an invalid email', { email: 'not-an-email' }],
    ['a missing first name', { firstName: '' }],
    ['a missing last name', { lastName: '   ' }],
  ])('answers 400 for %s', async (_label, overrides) => {
    expect((await register(build(), overrides)).response.status).toBe(400);
  });
});

describe('POST /api/v1/auth/login (AUTH-2)', () => {
  it('returns an access token and the profile, and sets the refresh cookie', async () => {
    const app = build();
    const { email } = await register(app);

    const response = await login(app, email);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      tokenType: 'Bearer',
      expiresIn: 900,
      user: { email, role: 'REQUESTER' },
    });
    expect((response.body as { accessToken: string }).accessToken.split('.')).toHaveLength(3);
    expect(response.body).not.toHaveProperty('refreshToken');
  });

  it('sets the refresh cookie as HttpOnly, SameSite=Strict and limited to the auth path', async () => {
    const app = build();
    const { email } = await register(app);

    const cookie = setCookieHeader(await login(app, email));

    expect(cookie).toMatch(/^refresh_token=[A-Za-z0-9_-]{43};/);
    expect(cookie).toContain('HttpOnly');
    expect(cookie).toContain('SameSite=Strict');
    expect(cookie).toContain('Path=/api/v1/auth');
    expect(cookie).toContain('Expires=');
    expect(cookie).not.toContain('Secure');
  });

  it('marks the cookie as Secure in production', async () => {
    const app = build({ config: { NODE_ENV: 'production' } });
    const { email } = await register(app);

    expect(setCookieHeader(await login(app, email))).toContain('Secure');
  });

  it('forbids caching of the response', async () => {
    const app = build();
    const { email } = await register(app);

    expect((await login(app, email)).headers['cache-control']).toBe('no-store');
  });

  it('stores only the hash of the refresh token', async () => {
    const { refreshToken } = await registerAndLogin(build());

    const row = await rowFor(refreshToken);

    expect(row).toBeDefined();
    expect(row?.tokenHash).not.toBe(refreshToken);
    expect(row?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('gives the refresh token a 7-day lifetime', async () => {
    const { refreshToken } = await registerAndLogin(build());

    const row = await rowFor(refreshToken);

    expect(row?.expiresAt.getTime()).toBe(clock.now().getTime() + 7 * 24 * 60 * 60 * 1000);
  });

  it('accepts the email with another capitalization or surrounding spaces', async () => {
    const app = build();
    const { email } = await register(app);

    expect((await login(app, `  ${email.toUpperCase()} `)).status).toBe(200);
  });

  it('answers the same 401 for a wrong password and for an unknown email', async () => {
    const app = build();
    const { email } = await register(app);

    const wrongPassword = await login(app, email, 'definitely the wrong password');
    const unknownEmail = await login(app, uniqueEmail());

    const strip = (response: request.Response) =>
      Object.fromEntries(
        Object.entries(response.body as Record<string, unknown>).filter(
          ([key]) => key !== 'requestId',
        ),
      );
    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(strip(wrongPassword)).toEqual(strip(unknownEmail));
    expect(strip(wrongPassword)).toMatchObject({ code: 'INVALID_CREDENTIALS' });
  });

  it('answers the same 401 for a deactivated user', async () => {
    const app = build();
    const { email } = await register(app);
    await testDb.db.update(users).set({ isActive: false }).where(eq(users.email, email));

    const response = await login(app, email);

    expect(response.status).toBe(401);
    expect(response.body).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  it('lets a user that must change the password sign in', async () => {
    const app = build();
    const { email } = await register(app);
    await testDb.db.update(users).set({ mustChangePassword: true }).where(eq(users.email, email));

    const response = await login(app, email);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ user: { mustChangePassword: true } });
  });

  it('upgrades a hash made with weaker parameters, keeping the same password', async () => {
    const app = build();
    const { email } = await register(app);
    const weak = await new PasswordHasher({ memoryKiB: 16, passes: 1, parallelism: 1 }).hash(
      PASSWORD,
    );
    await testDb.db.update(users).set({ passwordHash: weak }).where(eq(users.email, email));

    expect((await login(app, email)).status).toBe(200);

    const [stored] = await testDb.db.select().from(users).where(eq(users.email, email));
    expect(stored?.passwordHash).toContain('$m=64,t=1,p=1$');
    expect(await fastHasher.verify(PASSWORD, stored?.passwordHash ?? '')).toBe(true);
  });

  it.each([
    ['a missing password', { email: 'a@example.com' }],
    ['a missing email', { password: PASSWORD }],
    ['an invalid email', { email: 'nope', password: PASSWORD }],
    ['an unknown field', { email: 'a@example.com', password: PASSWORD, role: 'ADMIN' }],
  ])('answers 400 for %s', async (_label, body) => {
    const response = await request(build().app).post('/api/v1/auth/login').send(body);

    expect(response.status).toBe(400);
  });

  it('blocks the client after 5 failed attempts and keeps blocking correct credentials', async () => {
    const app = build({
      rateLimits: {
        login: { limit: 5, windowMs: 15 * 60_000 },
        register: { limit: 1_000, windowMs: 60_000 },
        refresh: { limit: 1_000, windowMs: 60_000 },
      },
    });
    const { email } = await register(app);

    for (let attempt = 0; attempt < 5; attempt++) {
      expect((await login(app, email, 'wrong password here')).status).toBe(401);
    }
    const blocked = await login(app, email, 'wrong password here');
    const stillBlocked = await login(app, email);

    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);
    expect(blocked.body).toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    expect(stillBlocked.status).toBe(429);
  });
});

describe('GET /api/v1/auth/me (AUTH-6)', () => {
  it('returns the profile of the signed-in user, without the password hash', async () => {
    const app = build();
    const { accessToken, email } = await registerAndLogin(app);

    const response = await request(app.app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      user: {
        id: expect.any(String) as unknown,
        firstName: 'Ana',
        lastName: 'García',
        email,
        role: 'REQUESTER',
        mustChangePassword: false,
      },
    });
  });

  it('answers 401 without a token', async () => {
    expect((await request(build().app).get('/api/v1/auth/me')).status).toBe(401);
  });

  it('answers 401 for an expired token', async () => {
    const app = build();
    const { accessToken } = await registerAndLogin(app);

    clock.advanceMinutes(16);

    expect(
      (await request(app.app).get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`))
        .status,
    ).toBe(401);
  });

  it('answers 401 right after the user is deactivated, before the token expires', async () => {
    const app = build();
    const { accessToken, userId } = await registerAndLogin(app);
    expect(
      (await request(app.app).get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`))
        .status,
    ).toBe(200);

    await testDb.db.update(users).set({ isActive: false }).where(eq(users.id, userId));

    expect(
      (await request(app.app).get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`))
        .status,
    ).toBe(401);
  });

  it('reflects a role change immediately', async () => {
    const app = build();
    const { accessToken, userId } = await registerAndLogin(app);

    await testDb.db.update(users).set({ role: 'TECHNICIAN' }).where(eq(users.id, userId));

    const response = await request(app.app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${accessToken}`);
    expect(response.body).toMatchObject({ user: { role: 'TECHNICIAN' } });
  });
});

describe('POST /api/v1/auth/refresh (AUTH-3)', () => {
  it('rotates the token: a new access token, a new refresh token, and the old one is marked as used', async () => {
    const app = build();
    const { refreshToken, accessToken } = await registerAndLogin(app);

    clock.advanceMinutes(1);
    const response = await refresh(app, refreshToken);
    const rotated = cookieValue(response);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ tokenType: 'Bearer', expiresIn: 900 });
    expect((response.body as { accessToken: string }).accessToken).not.toBe(accessToken);
    expect(rotated).toBeDefined();
    expect(rotated).not.toBe(refreshToken);
    expect((await rowFor(refreshToken))?.usedAt).toBeInstanceOf(Date);
    expect((await rowFor(rotated ?? ''))?.usedAt).toBeNull();
  });

  it('keeps the rotated tokens in the same family', async () => {
    const app = build();
    const { refreshToken } = await registerAndLogin(app);

    const rotated = cookieValue(await refresh(app, refreshToken)) ?? '';

    expect((await rowFor(rotated))?.familyId).toBe((await rowFor(refreshToken))?.familyId);
  });

  it('issues an access token that works', async () => {
    const app = build();
    const { refreshToken } = await registerAndLogin(app);

    const response = await refresh(app, refreshToken);
    const accessToken = (response.body as { accessToken: string }).accessToken;

    expect(
      (await request(app.app).get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`))
        .status,
    ).toBe(200);
  });

  it('revokes the whole family when a used token is presented again', async () => {
    const app = build();
    const { refreshToken } = await registerAndLogin(app);
    const second = cookieValue(await refresh(app, refreshToken)) ?? '';
    const familyId = (await rowFor(refreshToken))?.familyId ?? '';

    const reuse = await refresh(app, refreshToken);

    expect(reuse.status).toBe(401);
    expect(reuse.body).toMatchObject({ code: 'INVALID_REFRESH_TOKEN' });
    expect((await tokenRows(familyId)).every((row) => row.revokedAt !== null)).toBe(true);
    expect((await refresh(app, second)).status).toBe(401);
  });

  it('answers 401 when the cookie is missing or the token is unknown', async () => {
    const app = build();

    expect((await refresh(app, undefined)).status).toBe(401);
    expect((await refresh(app, 'garbage')).status).toBe(401);
    expect((await refresh(app, 'A'.repeat(43))).status).toBe(401);
  });

  it('answers 401 once the refresh token has expired', async () => {
    const app = build();
    const { refreshToken } = await registerAndLogin(app);

    clock.advanceDays(8);

    expect((await refresh(app, refreshToken)).status).toBe(401);
  });

  it('extends the lifetime on every rotation, up to the absolute limit of the session', async () => {
    const app = build();
    const started = clock.now().getTime();
    const day = 24 * 60 * 60 * 1000;
    let token = (await registerAndLogin(app)).refreshToken;

    for (const advance of [6, 6, 6, 6]) {
      clock.advanceDays(advance);
      const response = await refresh(app, token);
      expect(response.status).toBe(200);
      token = cookieValue(response) ?? '';
    }
    clock.advanceDays(5); // day 29 of the session
    const last = await refresh(app, token);
    expect(last.status).toBe(200);
    token = cookieValue(last) ?? '';

    expect((await rowFor(token))?.expiresAt.getTime()).toBe(started + 30 * day);

    clock.advanceDays(2); // day 31: beyond the absolute limit
    expect((await refresh(app, token)).status).toBe(401);
  });

  it('answers 403 when the request comes from another origin, and does not consume the token', async () => {
    const app = build();
    const { refreshToken } = await registerAndLogin(app);

    const forged = await refresh(app, refreshToken, 'https://evil.example.com');

    expect(forged.status).toBe(403);
    expect(forged.body).toMatchObject({ code: 'ORIGIN_NOT_ALLOWED' });
    expect((await rowFor(refreshToken))?.usedAt).toBeNull();
  });

  it('accepts the configured application origin, and requests with no Origin header', async () => {
    const app = build();
    const { refreshToken } = await registerAndLogin(app);

    const withOrigin = await refresh(app, refreshToken, APP_ORIGIN);
    const next = cookieValue(withOrigin) ?? '';

    expect(withOrigin.status).toBe(200);
    expect((await refresh(app, next)).status).toBe(200);
  });

  it('refuses to renew the session of a user that was deactivated, and revokes it', async () => {
    const app = build();
    const { refreshToken, userId } = await registerAndLogin(app);
    await testDb.db.update(users).set({ isActive: false }).where(eq(users.id, userId));

    const response = await refresh(app, refreshToken);

    expect(response.status).toBe(401);
    const familyId = (await rowFor(refreshToken))?.familyId ?? '';
    expect((await tokenRows(familyId)).every((row) => row.revokedAt !== null)).toBe(true);
  });

  it('lets only one of two simultaneous requests with the same token succeed', async () => {
    const app = build();
    const { refreshToken } = await registerAndLogin(app);

    const results = await Promise.all([refresh(app, refreshToken), refresh(app, refreshToken)]);

    expect(results.map((response) => response.status).sort()).toEqual([200, 401]);
  });
});

describe('POST /api/v1/auth/logout (AUTH-4)', () => {
  it('revokes the session and clears the cookie', async () => {
    const app = build();
    const { refreshToken } = await registerAndLogin(app);

    const response = await request(app.app)
      .post('/api/v1/auth/logout')
      .set('Cookie', `refresh_token=${refreshToken}`);

    expect(response.status).toBe(204);
    expect(setCookieHeader(response)).toMatch(/^refresh_token=;/);
    expect(setCookieHeader(response)).toContain('Path=/api/v1/auth');
    expect((await refresh(app, refreshToken)).status).toBe(401);
  });

  it('revokes every token of the session, including the rotated ones', async () => {
    const app = build();
    const { refreshToken } = await registerAndLogin(app);
    const rotated = cookieValue(await refresh(app, refreshToken)) ?? '';

    await request(app.app).post('/api/v1/auth/logout').set('Cookie', `refresh_token=${rotated}`);

    const familyId = (await rowFor(refreshToken))?.familyId ?? '';
    expect((await tokenRows(familyId)).every((row) => row.revokedAt !== null)).toBe(true);
    expect((await refresh(app, rotated)).status).toBe(401);
  });

  it('does not affect the other sessions of the same user', async () => {
    const app = build();
    const first = await registerAndLogin(app);
    const second = cookieValue(await login(app, first.email)) ?? '';

    await request(app.app)
      .post('/api/v1/auth/logout')
      .set('Cookie', `refresh_token=${first.refreshToken}`);

    expect((await refresh(app, second)).status).toBe(200);
  });

  it('is idempotent: signing out without a session still answers 204', async () => {
    const app = build();

    expect((await request(app.app).post('/api/v1/auth/logout')).status).toBe(204);
    expect(
      (await request(app.app).post('/api/v1/auth/logout').set('Cookie', 'refresh_token=unknown'))
        .status,
    ).toBe(204);
  });

  it('answers 403 when the request comes from another origin, and keeps the session', async () => {
    const app = build();
    const { refreshToken } = await registerAndLogin(app);

    const forged = await request(app.app)
      .post('/api/v1/auth/logout')
      .set('Cookie', `refresh_token=${refreshToken}`)
      .set('Origin', 'https://evil.example.com');

    expect(forged.status).toBe(403);
    expect((await refresh(app, refreshToken)).status).toBe(200);
  });
});

describe('POST /api/v1/auth/change-password (AUTH-8)', () => {
  const NEW_PASSWORD = 'a brand new passphrase';

  function change(app: TestApp, accessToken: string | undefined, body: Record<string, unknown>) {
    const call = request(app.app).post('/api/v1/auth/change-password');
    if (accessToken !== undefined) {
      void call.set('Authorization', `Bearer ${accessToken}`);
    }
    return call.send(body);
  }

  it('answers 401 without a session', async () => {
    expect(
      (await change(build(), undefined, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD }))
        .status,
    ).toBe(401);
  });

  it('answers 422 when the current password is wrong, and changes nothing', async () => {
    const app = build();
    const { email, accessToken } = await registerAndLogin(app);

    const response = await change(app, accessToken, {
      currentPassword: 'not my password!!',
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code: 'INVALID_CURRENT_PASSWORD' });
    expect((await login(app, email)).status).toBe(200);
  });

  it('answers 422 when the new password equals the current one', async () => {
    const app = build();
    const { accessToken } = await registerAndLogin(app);

    const response = await change(app, accessToken, {
      currentPassword: PASSWORD,
      newPassword: PASSWORD,
    });

    expect(response.status).toBe(422);
    expect(response.body).toMatchObject({ code: 'PASSWORD_UNCHANGED' });
  });

  it('answers 400 when the new password is too short', async () => {
    const app = build();
    const { accessToken } = await registerAndLogin(app);

    expect(
      (await change(app, accessToken, { currentPassword: PASSWORD, newPassword: 'short' })).status,
    ).toBe(400);
  });

  it('switches the password and ends every other session, keeping the current device signed in', async () => {
    const app = build();
    const { email, accessToken, refreshToken } = await registerAndLogin(app);
    const otherDevice = cookieValue(await login(app, email)) ?? '';

    const response = await change(app, accessToken, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    const newSession = cookieValue(response) ?? '';

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ tokenType: 'Bearer', user: { email } });
    expect((await login(app, email, PASSWORD)).status).toBe(401);
    expect((await login(app, email, NEW_PASSWORD)).status).toBe(200);
    expect((await refresh(app, refreshToken)).status).toBe(401);
    expect((await refresh(app, otherDevice)).status).toBe(401);
    expect((await refresh(app, newSession)).status).toBe(200);
  });

  it('walks a user with a temporary password through the whole flow (AUTH-2, AUTH-7)', async () => {
    const app = build();
    const { email } = await register(app);
    await testDb.db.update(users).set({ mustChangePassword: true }).where(eq(users.email, email));

    const session = await login(app, email);
    const temporary = (session.body as { accessToken: string }).accessToken;
    const blocked = await request(app.app)
      .get('/api/v1/protected')
      .set('Authorization', `Bearer ${temporary}`);
    const me = await request(app.app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${temporary}`);

    expect(blocked.status).toBe(403);
    expect(blocked.body).toMatchObject({ code: 'PASSWORD_CHANGE_REQUIRED' });
    expect(me.body).toMatchObject({ user: { mustChangePassword: true } });

    const changed = await change(app, temporary, {
      currentPassword: PASSWORD,
      newPassword: NEW_PASSWORD,
    });
    const fresh = (changed.body as { accessToken: string }).accessToken;

    expect(changed.status).toBe(200);
    expect(changed.body).toMatchObject({ user: { mustChangePassword: false } });
    expect(
      (await request(app.app).get('/api/v1/protected').set('Authorization', `Bearer ${fresh}`))
        .status,
    ).toBe(200);
  });
});

describe('authentication responses', () => {
  it('forbid caching, also when they are errors', async () => {
    const app = build();

    expect(
      (await request(app.app).post('/api/v1/auth/login').send({})).headers['cache-control'],
    ).toBe('no-store');
    expect((await request(app.app).get('/api/v1/auth/me')).headers['cache-control']).toBe(
      'no-store',
    );
  });

  it('never write passwords or tokens to the logs', async () => {
    const chunks: string[] = [];
    const logStream = new Writable({
      write(chunk: Buffer, _encoding, callback) {
        chunks.push(chunk.toString());
        callback();
      },
    });
    const app = build({ logStream });
    const secretPassword = 'log-leak-canary-password-123';
    const { response: registered, email } = await register(app, { password: secretPassword });
    const session = await login(app, email, secretPassword);
    const accessToken = (session.body as { accessToken: string }).accessToken;
    const refreshToken = cookieValue(session) ?? '';
    await request(app.app).get('/api/v1/auth/me').set('Authorization', `Bearer ${accessToken}`);
    const rotated = await refresh(app, refreshToken);
    await request(app.app)
      .post('/api/v1/auth/login')
      .send({ email, password: 'wrong-canary-password-456' });

    expect(registered.status).toBe(201);
    await vi.waitFor(() => {
      expect(chunks.join('').match(/request completed/g)?.length ?? 0).toBeGreaterThanOrEqual(5);
    });

    const logs = chunks.join('');
    for (const secret of [
      secretPassword,
      'wrong-canary-password-456',
      accessToken,
      refreshToken,
      cookieValue(rotated) ?? 'x',
    ]) {
      expect(logs).not.toContain(secret);
    }
  });
});
