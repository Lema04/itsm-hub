/** Extracts the SQLSTATE code from a PostgreSQL error, even when Drizzle wraps it in another error. */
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

export const UNIQUE_VIOLATION = '23505';

export function isUniqueViolation(error: unknown): boolean {
  return pgErrorCode(error) === UNIQUE_VIOLATION;
}
