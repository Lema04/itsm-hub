import type { z } from 'zod';
import { ValidationError, type FieldError } from '../errors/app-error.js';

/**
 * Parses untrusted input with a Zod schema and returns the typed result.
 * Throws a ValidationError (HTTP 400) listing every invalid field.
 * Use strict object schemas so that unknown fields are rejected, not ignored.
 */
export function parse<S extends z.ZodType>(schema: S, data: unknown): z.output<S> {
  const result = schema.safeParse(data);

  if (result.success) {
    return result.data;
  }

  const errors: FieldError[] = result.error.issues.flatMap((issue) => {
    if (issue.code === 'unrecognized_keys') {
      return issue.keys.map((key) => ({
        field: [...issue.path, key].join('.'),
        message: 'Unknown field.',
        code: 'unrecognized_key',
      }));
    }
    return [{ field: issue.path.join('.'), message: issue.message, code: issue.code }];
  });

  throw new ValidationError(errors);
}
