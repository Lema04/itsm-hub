import { z } from 'zod';

const logLevels = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    LOG_LEVEL: z.enum(logLevels).default('info'),
    DATABASE_URL: z
      .string()
      .min(1)
      .refine((value) => /^postgres(ql)?:\/\//.test(value), {
        error: 'must be a PostgreSQL connection URL (postgres://...)',
      }),
    DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
    JWT_SECRET: z.string().min(32, { error: 'must be at least 32 characters long' }),
    ACCESS_TOKEN_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
    REFRESH_SESSION_MAX_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    APP_ORIGIN: z
      .url({
        protocol: /^https?$/,
        error: 'must be an http(s) URL such as https://app.example.com',
      })
      .transform((value) => new URL(value).origin),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  })
  .refine((env) => env.NODE_ENV !== 'production' || !env.JWT_SECRET.startsWith('change-me'), {
    path: ['JWT_SECRET'],
    error: 'is still the placeholder from .env.example; generate a real secret',
  })
  .refine((env) => env.REFRESH_SESSION_MAX_DAYS >= env.REFRESH_TOKEN_TTL_DAYS, {
    path: ['REFRESH_SESSION_MAX_DAYS'],
    error: 'must be greater than or equal to REFRESH_TOKEN_TTL_DAYS',
  });

export interface Config {
  readonly nodeEnv: 'development' | 'test' | 'production';
  readonly port: number;
  readonly logLevel: (typeof logLevels)[number];
  /** Contains credentials: it must never be logged. */
  readonly databaseUrl: string;
  readonly databasePoolMax: number;
  /** Signing secret of the access tokens: it must never be logged. */
  readonly jwtSecret: string;
  readonly accessTokenTtlMinutes: number;
  readonly refreshTokenTtlDays: number;
  readonly refreshSessionMaxDays: number;
  /** Origin of the web application, used to validate cookie-authenticated requests. */
  readonly appOrigin: string;
  /** Number of reverse proxies in front of the server (0 when it is exposed directly). */
  readonly trustProxyHops: number;
}

export class ConfigError extends Error {
  constructor(readonly problems: readonly string[]) {
    super(`Invalid environment configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'ConfigError';
  }
}

/**
 * Validates the environment and returns a typed configuration.
 * It fails fast: the server must not start with a missing or invalid variable.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = envSchema.safeParse(env);

  if (!result.success) {
    throw new ConfigError(
      result.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`),
    );
  }

  const data = result.data;
  return {
    nodeEnv: data.NODE_ENV,
    port: data.PORT,
    logLevel: data.LOG_LEVEL,
    databaseUrl: data.DATABASE_URL,
    databasePoolMax: data.DATABASE_POOL_MAX,
    jwtSecret: data.JWT_SECRET,
    accessTokenTtlMinutes: data.ACCESS_TOKEN_TTL_MINUTES,
    refreshTokenTtlDays: data.REFRESH_TOKEN_TTL_DAYS,
    refreshSessionMaxDays: data.REFRESH_SESSION_MAX_DAYS,
    appOrigin: data.APP_ORIGIN,
    trustProxyHops: data.TRUST_PROXY_HOPS,
  };
}
