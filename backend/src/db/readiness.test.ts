import { describe, expect, it, vi } from 'vitest';
import { createDatabaseReadinessCheck } from './readiness.js';

describe('createDatabaseReadinessCheck', () => {
  it('is named after the dependency it verifies', () => {
    expect(createDatabaseReadinessCheck({ query: vi.fn() }).name).toBe('database');
  });

  it('resolves when the database answers a trivial query', async () => {
    const query = vi.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] });

    await expect(createDatabaseReadinessCheck({ query }).check()).resolves.toBeUndefined();
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });

  it('rejects when the database is unreachable', async () => {
    const query = vi.fn().mockRejectedValue(new Error('connection refused'));

    await expect(createDatabaseReadinessCheck({ query }).check()).rejects.toThrow(
      'connection refused',
    );
  });
});
