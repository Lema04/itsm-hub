import { SignJWT } from 'jose';
import { describe, expect, it } from 'vitest';
import { AccessTokenService } from './access-token.service.js';

const SECRET = 'test-secret-with-at-least-thirty-two-characters';
const USER_ID = '0195f1c2-7d2a-7000-8000-000000000001';

function createService(options: { secret?: string; now?: () => Date; ttlMinutes?: number } = {}) {
  let current = new Date('2026-12-14T10:00:00Z');
  const clock = options.now ?? (() => current);
  return {
    service: new AccessTokenService({
      secret: options.secret ?? SECRET,
      ttlMinutes: options.ttlMinutes ?? 15,
      clock,
    }),
    advance: (minutes: number) => {
      current = new Date(current.getTime() + minutes * 60_000);
    },
  };
}

function decodePayload(token: string): Record<string, unknown> {
  const payload = token.split('.')[1] ?? '';
  return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
}

describe('AccessTokenService', () => {
  it('signs a token that verifies back to the user id', async () => {
    const { service } = createService();

    const { token } = await service.sign(USER_ID);

    expect(await service.verify(token)).toBe(USER_ID);
  });

  it('reports the lifetime in seconds', async () => {
    const { service } = createService({ ttlMinutes: 15 });

    expect((await service.sign(USER_ID)).expiresInSeconds).toBe(900);
  });

  it('only identifies the user: no role or other data travels in the token', async () => {
    const { service } = createService();
    const { token } = await service.sign(USER_ID);

    expect(Object.keys(decodePayload(token)).sort()).toEqual(['aud', 'exp', 'iat', 'iss', 'sub']);
  });

  it('accepts the token until it expires and rejects it afterwards', async () => {
    const { service, advance } = createService({ ttlMinutes: 15 });
    const { token } = await service.sign(USER_ID);

    advance(14);
    expect(await service.verify(token)).toBe(USER_ID);

    advance(2);
    expect(await service.verify(token)).toBeUndefined();
  });

  it('rejects a token signed with another secret', async () => {
    const { service: other } = createService({
      secret: 'another-secret-with-at-least-thirty-two-chars',
    });
    const { service } = createService();

    expect(await service.verify((await other.sign(USER_ID)).token)).toBeUndefined();
  });

  it('rejects a tampered payload', async () => {
    const { service } = createService();
    const { token } = await service.sign(USER_ID);
    const [header, payload, signature] = token.split('.');
    const forged = Buffer.from(
      JSON.stringify({ ...decodePayload(token), sub: 'someone-else' }),
    ).toString('base64url');

    expect(payload).not.toBe(forged);
    expect(await service.verify(`${header ?? ''}.${forged}.${signature ?? ''}`)).toBeUndefined();
  });

  it('rejects a token that uses the "none" algorithm', async () => {
    const { service } = createService();
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ sub: USER_ID, iss: 'itsm-hub', aud: 'itsm-hub-api', exp: 4_102_444_800 }),
    ).toString('base64url');

    expect(await service.verify(`${header}.${payload}.`)).toBeUndefined();
  });

  it('rejects a token signed with a different HMAC algorithm', async () => {
    const { service } = createService();
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS512' })
      .setSubject(USER_ID)
      .setIssuer('itsm-hub')
      .setAudience('itsm-hub-api')
      .setExpirationTime('15m')
      .sign(new TextEncoder().encode(SECRET));

    expect(await service.verify(token)).toBeUndefined();
  });

  it.each([
    ['wrong issuer', 'other-issuer', 'itsm-hub-api'],
    ['wrong audience', 'itsm-hub', 'other-audience'],
  ])('rejects a token with the %s', async (_label, issuer, audience) => {
    const { service } = createService();
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(USER_ID)
      .setIssuer(issuer)
      .setAudience(audience)
      .setExpirationTime('15m')
      .sign(new TextEncoder().encode(SECRET));

    expect(await service.verify(token)).toBeUndefined();
  });

  it('rejects a token without a subject', async () => {
    const { service } = createService();
    const token = await new SignJWT({})
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer('itsm-hub')
      .setAudience('itsm-hub-api')
      .setExpirationTime('15m')
      .sign(new TextEncoder().encode(SECRET));

    expect(await service.verify(token)).toBeUndefined();
  });

  it.each(['', 'garbage', 'a.b.c', 'Bearer abc'])(
    'rejects malformed input without throwing: "%s"',
    async (input) => {
      const { service } = createService();

      expect(await service.verify(input)).toBeUndefined();
    },
  );
});
