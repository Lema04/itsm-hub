import express from 'express';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createLogger } from '../../shared/logger.js';
import { buildTestConfig } from '../../test/config.js';
import type { User } from '../users/users.schema.js';
import { AccessTokenService } from './access-token.service.js';
import { createAuthMiddleware, getAuthenticatedUser } from './auth.middleware.js';

const SECRET = 'test-secret-with-at-least-thirty-two-characters';

function buildUser(overrides: Partial<User> = {}): User {
  return {
    id: '0195f1c2-7d2a-7000-8000-000000000001',
    firstName: 'Ana',
    lastName: 'García',
    email: 'ana@example.com',
    passwordHash: 'hash',
    role: 'REQUESTER',
    isActive: true,
    mustChangePassword: false,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    ...overrides,
  };
}

let now: Date;
let store: Map<string, User>;

function setup() {
  const accessTokens = new AccessTokenService({ secret: SECRET, ttlMinutes: 15, clock: () => now });
  const middleware = createAuthMiddleware({
    accessTokens,
    users: { findById: (id) => Promise.resolve(store.get(id)) },
  });

  const routes = express.Router();
  routes.get('/protected', middleware.requireAuth, (req, res) => {
    res.json({ id: getAuthenticatedUser(req).id, role: getAuthenticatedUser(req).role });
  });
  routes.get('/password-change', middleware.requireAuthAllowingPasswordChange, (_req, res) => {
    res.json({ ok: true });
  });
  routes.get('/admin', middleware.requireAuth, middleware.requireRole('ADMIN'), (_req, res) => {
    res.json({ ok: true });
  });
  routes.get(
    '/admin-or-technician',
    middleware.requireAuth,
    middleware.requireRole('ADMIN', 'TECHNICIAN'),
    (_req, res) => {
      res.json({ ok: true });
    },
  );
  routes.get('/role-without-auth', middleware.requireRole('ADMIN'), (_req, res) => {
    res.json({ ok: true });
  });

  const config = buildTestConfig();
  const app = createApp({ config, logger: createLogger(config), routers: [routes] });
  const tokenFor = async (user: User) => `Bearer ${(await accessTokens.sign(user.id)).token}`;
  return { app, tokenFor, accessTokens };
}

beforeEach(() => {
  now = new Date('2026-12-14T10:00:00Z');
  store = new Map();
});

describe('requireAuth', () => {
  it('rejects a request without credentials with 401 and a WWW-Authenticate challenge', async () => {
    const { app } = setup();

    const response = await request(app).get('/protected');

    expect(response.status).toBe(401);
    expect(response.headers['www-authenticate']).toBe('Bearer');
    expect(response.headers['content-type']).toMatch(/application\/problem\+json/);
    expect(response.body).toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it.each(['Basic dXNlcjpwYXNz', 'Bearer', 'Bearer ', 'Bearer a b', 'bearer', 'Token abc', 'abc'])(
    'rejects a malformed Authorization header: "%s"',
    async (header) => {
      const { app } = setup();

      expect((await request(app).get('/protected').set('Authorization', header)).status).toBe(401);
    },
  );

  it('rejects an invalid token', async () => {
    const { app } = setup();

    expect(
      (await request(app).get('/protected').set('Authorization', 'Bearer not.a.jwt')).status,
    ).toBe(401);
  });

  it('rejects an expired token', async () => {
    const user = buildUser();
    store.set(user.id, user);
    const { app, tokenFor } = setup();
    const token = await tokenFor(user);

    now = new Date(now.getTime() + 16 * 60_000);

    expect((await request(app).get('/protected').set('Authorization', token)).status).toBe(401);
  });

  it('accepts a valid token and exposes the user to the handler', async () => {
    const user = buildUser({ role: 'TECHNICIAN' });
    store.set(user.id, user);
    const { app, tokenFor } = setup();

    const response = await request(app)
      .get('/protected')
      .set('Authorization', await tokenFor(user));

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ id: user.id, role: 'TECHNICIAN' });
  });

  it('accepts the scheme in any letter case', async () => {
    const user = buildUser();
    store.set(user.id, user);
    const { app, tokenFor } = setup();
    const token = (await tokenFor(user)).replace('Bearer', 'bEaReR');

    expect((await request(app).get('/protected').set('Authorization', token)).status).toBe(200);
  });

  it('rejects a valid token whose user does not exist', async () => {
    const { app, tokenFor } = setup();

    expect(
      (
        await request(app)
          .get('/protected')
          .set('Authorization', await tokenFor(buildUser()))
      ).status,
    ).toBe(401);
  });

  it('rejects a valid token as soon as the user is deactivated', async () => {
    const user = buildUser();
    store.set(user.id, user);
    const { app, tokenFor } = setup();
    const token = await tokenFor(user);
    expect((await request(app).get('/protected').set('Authorization', token)).status).toBe(200);

    store.set(user.id, { ...user, isActive: false });

    expect((await request(app).get('/protected').set('Authorization', token)).status).toBe(401);
  });

  it('reads the role from the database on every request, not from the token', async () => {
    const user = buildUser({ role: 'ADMIN' });
    store.set(user.id, user);
    const { app, tokenFor } = setup();
    const token = await tokenFor(user);
    expect((await request(app).get('/admin').set('Authorization', token)).status).toBe(200);

    store.set(user.id, { ...user, role: 'REQUESTER' });

    expect((await request(app).get('/admin').set('Authorization', token)).status).toBe(403);
  });
});

describe('users that must change their password', () => {
  it('are rejected by requireAuth with 403 PASSWORD_CHANGE_REQUIRED', async () => {
    const user = buildUser({ mustChangePassword: true });
    store.set(user.id, user);
    const { app, tokenFor } = setup();

    const response = await request(app)
      .get('/protected')
      .set('Authorization', await tokenFor(user));

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: 'PASSWORD_CHANGE_REQUIRED' });
  });

  it('can use the routes that allow a password change', async () => {
    const user = buildUser({ mustChangePassword: true });
    store.set(user.id, user);
    const { app, tokenFor } = setup();

    expect(
      (
        await request(app)
          .get('/password-change')
          .set('Authorization', await tokenFor(user))
      ).status,
    ).toBe(200);
  });
});

describe('requireRole', () => {
  it('lets an allowed role through', async () => {
    const user = buildUser({ role: 'ADMIN' });
    store.set(user.id, user);
    const { app, tokenFor } = setup();

    expect(
      (
        await request(app)
          .get('/admin')
          .set('Authorization', await tokenFor(user))
      ).status,
    ).toBe(200);
  });

  it('rejects another role with 403 FORBIDDEN', async () => {
    const user = buildUser({ role: 'TECHNICIAN' });
    store.set(user.id, user);
    const { app, tokenFor } = setup();

    const response = await request(app)
      .get('/admin')
      .set('Authorization', await tokenFor(user));

    expect(response.status).toBe(403);
    expect(response.body).toMatchObject({ code: 'FORBIDDEN' });
  });

  it('accepts any of several roles', async () => {
    const technician = buildUser({ role: 'TECHNICIAN' });
    store.set(technician.id, technician);
    const { app, tokenFor } = setup();

    expect(
      (
        await request(app)
          .get('/admin-or-technician')
          .set('Authorization', await tokenFor(technician))
      ).status,
    ).toBe(200);
  });

  it('fails closed when it runs without authentication in front of it', async () => {
    const { app } = setup();

    expect((await request(app).get('/role-without-auth')).status).toBe(401);
  });
});
