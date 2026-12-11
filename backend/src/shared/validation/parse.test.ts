import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { ValidationError } from '../errors/app-error.js';
import { parse } from './parse.js';

const schema = z.strictObject({
  title: z.string().min(3),
  author: z.strictObject({ name: z.string() }),
});

function errorsOf(input: unknown): unknown {
  try {
    parse(schema, input);
  } catch (error) {
    if (error instanceof ValidationError) {
      return error.extensions.errors;
    }
    throw error;
  }
  return undefined;
}

describe('parse', () => {
  it('returns the typed data when the input is valid', () => {
    expect(parse(schema, { title: 'Printer', author: { name: 'Ana' } })).toEqual({
      title: 'Printer',
      author: { name: 'Ana' },
    });
  });

  it('throws a 400 ValidationError for invalid input', () => {
    expect(() => parse(schema, { title: 'ab', author: { name: 'Ana' } })).toThrow(ValidationError);
    try {
      parse(schema, { title: 'ab', author: { name: 'Ana' } });
    } catch (error) {
      expect(error).toMatchObject({ status: 400, code: 'VALIDATION_ERROR' });
    }
  });

  it('reports the field of each invalid value', () => {
    expect(errorsOf({ title: 'ab', author: { name: 7 } })).toEqual([
      expect.objectContaining({ field: 'title' }),
      expect.objectContaining({ field: 'author.name' }),
    ]);
  });

  it('rejects unknown fields instead of ignoring them, one error per field', () => {
    expect(
      errorsOf({ title: 'Printer', author: { name: 'Ana', role: 'admin' }, status: 'OPEN' }),
    ).toEqual(
      expect.arrayContaining([
        { field: 'author.role', message: 'Unknown field.', code: 'unrecognized_key' },
        { field: 'status', message: 'Unknown field.', code: 'unrecognized_key' },
      ]),
    );
  });
});
