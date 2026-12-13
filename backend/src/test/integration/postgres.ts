/** Image used by Testcontainers. Keep it in sync with compose.yaml (ADR-028). */
export const POSTGRES_IMAGE = 'postgres:18.7';

/** Migrated database that every test database is cloned from. */
export const TEMPLATE_DATABASE = 'itsm_template';

export function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

/** Extracts the SQLSTATE code from a PostgreSQL error, even when Drizzle wraps it. */
export function pgErrorCode(error: unknown): string | undefined {
  let current: unknown = error;

  for (let depth = 0; depth < 5 && current !== undefined; depth++) {
    if (typeof current === 'object' && current !== null && 'code' in current) {
      const code = current.code;
      if (typeof code === 'string') {
        return code;
      }
    }
    current = current instanceof Error ? current.cause : undefined;
  }
  return undefined;
}

/** Awaits a promise that must fail and returns the SQLSTATE code of the failure. */
export async function failureCode(promise: PromiseLike<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return pgErrorCode(error);
  }
  throw new Error('Expected the statement to fail, but it succeeded.');
}

/** SQLSTATE codes used by the assertions. */
export const PG_ERROR = {
  notNullViolation: '23502',
  restrictViolation: '23001',
  foreignKeyViolation: '23503',
  uniqueViolation: '23505',
  checkViolation: '23514',
  invalidTextRepresentation: '22P02',
} as const;
