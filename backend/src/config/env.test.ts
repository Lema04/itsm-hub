import { describe, expect, it } from 'vitest';
import { testEnv } from '../test/config.js';
import { ConfigError, loadConfig } from './env.js';

const DATABASE_URL = 'postgres://user:secret@localhost:5432/itsm_hub';
const JWT_SECRET = 'test-secret-with-at-least-thirty-two-characters';

/** A valid environment that leaves NODE_ENV, PORT and LOG_LEVEL unset, so their defaults apply. */
function envWithDefaults(overrides: Record<string, string> = {}): Record<string, string> {
  const rest = Object.entries(testEnv()).filter(
    ([name]) => name !== 'NODE_ENV' && name !== 'LOG_LEVEL',
  );
  return { ...Object.fromEntries(rest), ...overrides };
}

/** The valid environment without one variable. */
function envWithout(name: string): Record<string, string> {
  return Object.fromEntries(Object.entries(testEnv()).filter(([key]) => key !== name));
}

describe('loadConfig', () => {
  it('applies defaults when only the required variables are set', () => {
    expect(loadConfig(envWithDefaults())).toEqual({
      nodeEnv: 'development',
      port: 3000,
      logLevel: 'info',
      databaseUrl: DATABASE_URL,
      databasePoolMax: 10,
      jwtSecret: JWT_SECRET,
      accessTokenTtlMinutes: 15,
      refreshTokenTtlDays: 7,
      refreshSessionMaxDays: 30,
      appOrigin: 'http://localhost:5173',
      trustProxyHops: 0,
    });
  });

  it('reads and coerces valid values', () => {
    const config = loadConfig(
      testEnv({
        NODE_ENV: 'production',
        PORT: '8080',
        LOG_LEVEL: 'warn',
        DATABASE_POOL_MAX: '25',
        ACCESS_TOKEN_TTL_MINUTES: '5',
        REFRESH_TOKEN_TTL_DAYS: '14',
        REFRESH_SESSION_MAX_DAYS: '60',
        TRUST_PROXY_HOPS: '2',
      }),
    );

    expect(config).toMatchObject({
      nodeEnv: 'production',
      port: 8080,
      logLevel: 'warn',
      databasePoolMax: 25,
      accessTokenTtlMinutes: 5,
      refreshTokenTtlDays: 14,
      refreshSessionMaxDays: 60,
      trustProxyHops: 2,
    });
  });

  it('ignores unrelated variables', () => {
    expect(loadConfig({ ...testEnv(), PATH: '/usr/bin', HOME: '/root' }).port).toBe(3000);
  });

  it.each(['abc', '0', '70000', '3000.5', '-1'])('rejects PORT=%s', (port) => {
    expect(() => loadConfig(testEnv({ PORT: port }))).toThrow(ConfigError);
    expect(() => loadConfig(testEnv({ PORT: port }))).toThrow(/PORT/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => loadConfig(testEnv({ NODE_ENV: 'staging' }))).toThrow(/NODE_ENV/);
  });

  it('reports every invalid variable at once', () => {
    const attempt = () => loadConfig(testEnv({ PORT: 'abc', LOG_LEVEL: 'loud' }));
    expect(attempt).toThrow(/PORT/);
    expect(attempt).toThrow(/LOG_LEVEL/);
  });

  describe('database', () => {
    it('requires DATABASE_URL', () => {
      expect(() => loadConfig(envWithout('DATABASE_URL'))).toThrow(/DATABASE_URL/);
    });

    it.each(['localhost:5432/db', 'mysql://user@host/db', ''])('rejects DATABASE_URL=%s', (url) => {
      expect(() => loadConfig(testEnv({ DATABASE_URL: url }))).toThrow(/DATABASE_URL/);
    });

    it('accepts the postgresql:// scheme', () => {
      expect(loadConfig(testEnv({ DATABASE_URL: 'postgresql://u:p@h/db' })).databaseUrl).toBe(
        'postgresql://u:p@h/db',
      );
    });

    it.each(['0', '101', 'many'])('rejects DATABASE_POOL_MAX=%s', (max) => {
      expect(() => loadConfig(testEnv({ DATABASE_POOL_MAX: max }))).toThrow(/DATABASE_POOL_MAX/);
    });
  });

  describe('authentication', () => {
    it('requires JWT_SECRET', () => {
      expect(() => loadConfig(envWithout('JWT_SECRET'))).toThrow(/JWT_SECRET/);
    });

    it('rejects a JWT_SECRET shorter than 32 characters', () => {
      expect(() => loadConfig(testEnv({ JWT_SECRET: 'too-short' }))).toThrow(/JWT_SECRET/);
    });

    it('rejects the placeholder secret of .env.example in production, but not in development', () => {
      const placeholder = 'change-me-generate-a-random-secret-of-at-least-32-characters';

      expect(() =>
        loadConfig(testEnv({ NODE_ENV: 'production', JWT_SECRET: placeholder })),
      ).toThrow(/placeholder/);
      expect(
        loadConfig(testEnv({ NODE_ENV: 'development', JWT_SECRET: placeholder })).jwtSecret,
      ).toBe(placeholder);
    });

    it('requires APP_ORIGIN', () => {
      expect(() => loadConfig(envWithout('APP_ORIGIN'))).toThrow(/APP_ORIGIN/);
    });

    it.each([
      ['https://app.example.com', 'https://app.example.com'],
      ['https://app.example.com/', 'https://app.example.com'],
      ['http://localhost:5173/some/path?x=1', 'http://localhost:5173'],
    ])('normalizes APP_ORIGIN %s to its origin', (value, origin) => {
      expect(loadConfig(testEnv({ APP_ORIGIN: value })).appOrigin).toBe(origin);
    });

    it.each(['not a url', 'ftp://example.com', 'localhost:5173'])(
      'rejects APP_ORIGIN=%s',
      (value) => {
        expect(() => loadConfig(testEnv({ APP_ORIGIN: value }))).toThrow(/APP_ORIGIN/);
      },
    );

    it.each([
      ['ACCESS_TOKEN_TTL_MINUTES', '0'],
      ['ACCESS_TOKEN_TTL_MINUTES', '61'],
      ['REFRESH_TOKEN_TTL_DAYS', '0'],
      ['REFRESH_TOKEN_TTL_DAYS', '91'],
      ['TRUST_PROXY_HOPS', '-1'],
      ['TRUST_PROXY_HOPS', '6'],
    ])('rejects %s=%s', (name, value) => {
      expect(() => loadConfig(testEnv({ [name]: value }))).toThrow(new RegExp(name));
    });

    it('requires the session lifetime to be at least the refresh token lifetime', () => {
      expect(() =>
        loadConfig(testEnv({ REFRESH_TOKEN_TTL_DAYS: '30', REFRESH_SESSION_MAX_DAYS: '7' })),
      ).toThrow(/REFRESH_SESSION_MAX_DAYS/);
    });
  });

  it('never includes secret values in its error messages', () => {
    const attempt = () => loadConfig(testEnv({ PORT: 'abc', JWT_SECRET: 'short-secret-value' }));

    expect(attempt).toThrow(ConfigError);
    expect(attempt).not.toThrow(/short-secret-value/);
    expect(attempt).not.toThrow(/secret@localhost/);
  });
});
