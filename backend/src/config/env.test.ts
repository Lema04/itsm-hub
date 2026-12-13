import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './env.js';

const DATABASE_URL = 'postgres://user:secret@localhost:5432/itsm_hub';

describe('loadConfig', () => {
  it('applies defaults when no variable is set', () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      nodeEnv: 'development',
      port: 3000,
      logLevel: 'info',
      databaseUrl: DATABASE_URL,
      databasePoolMax: 10,
    });
  });

  it('reads and coerces valid values', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      PORT: '8080',
      LOG_LEVEL: 'warn',
      DATABASE_URL,
      DATABASE_POOL_MAX: '25',
    });
    expect(config).toEqual({
      nodeEnv: 'production',
      port: 8080,
      logLevel: 'warn',
      databaseUrl: DATABASE_URL,
      databasePoolMax: 25,
    });
  });

  it('ignores unrelated variables', () => {
    expect(loadConfig({ PATH: '/usr/bin', HOME: '/root', DATABASE_URL }).port).toBe(3000);
  });

  it.each(['abc', '0', '70000', '3000.5', '-1'])('rejects PORT=%s', (port) => {
    expect(() => loadConfig({ PORT: port, DATABASE_URL })).toThrow(ConfigError);
    expect(() => loadConfig({ PORT: port, DATABASE_URL })).toThrow(/PORT/);
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => loadConfig({ NODE_ENV: 'staging', DATABASE_URL })).toThrow(/NODE_ENV/);
  });

  it('reports every invalid variable at once', () => {
    const attempt = () => loadConfig({ PORT: 'abc', LOG_LEVEL: 'loud', DATABASE_URL });
    expect(attempt).toThrow(/PORT/);
    expect(attempt).toThrow(/LOG_LEVEL/);
  });

  it('requires DATABASE_URL', () => {
    expect(() => loadConfig({})).toThrow(/DATABASE_URL/);
  });

  it.each(['localhost:5432/db', 'mysql://user@host/db', ''])('rejects DATABASE_URL=%s', (url) => {
    expect(() => loadConfig({ DATABASE_URL: url })).toThrow(/DATABASE_URL/);
  });

  it('accepts the postgresql:// scheme', () => {
    expect(loadConfig({ DATABASE_URL: 'postgresql://u:p@h/db' }).databaseUrl).toBe(
      'postgresql://u:p@h/db',
    );
  });

  it.each(['0', '101', 'many'])('rejects DATABASE_POOL_MAX=%s', (max) => {
    expect(() => loadConfig({ DATABASE_URL, DATABASE_POOL_MAX: max })).toThrow(/DATABASE_POOL_MAX/);
  });

  it('never includes the connection string in its error messages', () => {
    const attempt = () => loadConfig({ DATABASE_URL, PORT: 'abc' });
    expect(attempt).toThrow(ConfigError);
    expect(attempt).not.toThrow(/secret/);
  });
});
