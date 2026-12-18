// Command line entry point: `pnpm db:seed-admin` (USR-0).
// Reads ADMIN_EMAIL and ADMIN_PASSWORD from the environment: no credentials live in the repository.
import { z } from 'zod';
import { ConfigError, loadConfig } from '../config/env.js';
import { emailSchema, newPassword } from '../modules/auth/auth.schemas.js';
import { PasswordHasher } from '../modules/auth/password-hasher.js';
import { seedAdmin } from '../modules/users/seed-admin.js';
import { UsersRepository } from '../modules/users/users.repository.js';
import { UsersService } from '../modules/users/users.service.js';
import { createLogger } from '../shared/logger.js';
import { createDatabase } from './client.js';

const seedEnvSchema = z.object({
  ADMIN_EMAIL: emailSchema,
  ADMIN_PASSWORD: newPassword,
  ADMIN_FIRST_NAME: z.string().trim().min(1).max(100).default('Admin'),
  ADMIN_LAST_NAME: z.string().trim().min(1).max(100).default('ITSM'),
});

async function main(): Promise<void> {
  const config = loadConfig();
  const env = seedEnvSchema.safeParse(process.env);
  if (!env.success) {
    throw new ConfigError(
      env.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    );
  }

  const logger = createLogger(config);
  const { db, close } = createDatabase(config, logger);

  try {
    const result = await seedAdmin(
      { users: new UsersService(new UsersRepository(db)), hasher: new PasswordHasher() },
      {
        email: env.data.ADMIN_EMAIL,
        password: env.data.ADMIN_PASSWORD,
        firstName: env.data.ADMIN_FIRST_NAME,
        lastName: env.data.ADMIN_LAST_NAME,
      },
    );
    logger.info(
      { result },
      result === 'created'
        ? 'Administrator created. It must change its password on first login'
        : 'An administrator already exists. Nothing to do',
    );
  } finally {
    await close();
  }
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError) {
    console.error(error.message);
  } else {
    console.error('Seeding failed:', error);
  }
  process.exit(1);
});
