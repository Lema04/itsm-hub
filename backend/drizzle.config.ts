import { defineConfig } from 'drizzle-kit';

// `db:generate` and `db:check` only read the schema; the URL is needed by tools that open a connection.
export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  casing: 'snake_case',
  strict: true,
  verbose: true,
  dbCredentials: { url: process.env.DATABASE_URL ?? '' },
});
