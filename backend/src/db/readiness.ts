import type pg from 'pg';
import type { ReadinessCheck } from '../modules/health/health.routes.js';

export function createDatabaseReadinessCheck(pool: Pick<pg.Pool, 'query'>): ReadinessCheck {
  return {
    name: 'database',
    check: async () => {
      await pool.query('SELECT 1');
    },
  };
}
