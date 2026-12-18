import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { eq } from 'drizzle-orm';
import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { testEnv } from '../../test/config.js';
import { createTestApp, fastHasher, TestClock } from '../../test/integration/app.js';
import { createTestDatabase, type TestDatabase } from '../../test/integration/test-database.js';
import { seedAdmin } from './seed-admin.js';
import { UsersRepository } from './users.repository.js';
import { users } from './users.schema.js';
import { UsersService } from './users.service.js';

const run = promisify(execFile);
const BACKEND_DIR = fileURLToPath(new URL('../../..', import.meta.url));
const TEMPORARY_PASSWORD = 'temporary-admin-password';

const databases: TestDatabase[] = [];

async function freshDatabase(): Promise<TestDatabase> {
  const database = await createTestDatabase();
  databases.push(database);
  return database;
}

afterEach(async () => {
  await Promise.all(databases.splice(0).map((database) => database.drop()));
});

function services(testDb: TestDatabase) {
  return { users: new UsersService(new UsersRepository(testDb.db)), hasher: fastHasher };
}

const input = {
  email: 'admin@example.com',
  password: TEMPORARY_PASSWORD,
  firstName: 'Admin',
  lastName: 'ITSM',
};

describe('seedAdmin (USR-0)', () => {
  it('creates an administrator that must change its password', async () => {
    const testDb = await freshDatabase();

    expect(await seedAdmin(services(testDb), input)).toBe('created');

    const [admin] = await testDb.db.select().from(users).where(eq(users.email, input.email));
    expect(admin).toMatchObject({ role: 'ADMIN', isActive: true, mustChangePassword: true });
    expect(admin?.passwordHash).toMatch(/^\$argon2id\$/);
    expect(admin?.passwordHash).not.toContain(TEMPORARY_PASSWORD);
  });

  it('does not duplicate the administrator when it runs twice', async () => {
    const testDb = await freshDatabase();

    expect(await seedAdmin(services(testDb), input)).toBe('created');
    expect(await seedAdmin(services(testDb), input)).toBe('already-exists');

    expect(await testDb.db.select().from(users).where(eq(users.role, 'ADMIN'))).toHaveLength(1);
  });

  it('does nothing when another administrator already exists', async () => {
    const testDb = await freshDatabase();
    await seedAdmin(services(testDb), { ...input, email: 'first@example.com' });

    expect(await seedAdmin(services(testDb), { ...input, email: 'second@example.com' })).toBe(
      'already-exists',
    );

    expect(await testDb.db.select().from(users)).toHaveLength(1);
  });

  it('is not triggered by users that are not administrators', async () => {
    const testDb = await freshDatabase();
    await new UsersService(new UsersRepository(testDb.db)).create({
      firstName: 'Tec',
      lastName: 'Nico',
      email: 'tech@example.com',
      passwordHash: 'x',
      role: 'TECHNICIAN',
    });

    expect(await seedAdmin(services(testDb), input)).toBe('created');
  });

  it('produces an account that can sign in but must change its password first', async () => {
    const testDb = await freshDatabase();
    await seedAdmin(services(testDb), input);
    const { app } = createTestApp({ db: testDb.db, clock: new TestClock() });

    const session = await request(app)
      .post('/api/v1/auth/login')
      .send({ email: input.email, password: TEMPORARY_PASSWORD });
    const token = (session.body as { accessToken: string }).accessToken;
    const blocked = await request(app)
      .get('/api/v1/protected')
      .set('Authorization', `Bearer ${token}`);

    expect(session.status).toBe(200);
    expect(blocked.status).toBe(403);
    expect(blocked.body).toMatchObject({ code: 'PASSWORD_CHANGE_REQUIRED' });
  });
});

describe('pnpm db:seed-admin (command line)', () => {
  async function seed(testDb: TestDatabase, extra: Record<string, string>) {
    const env = {
      ...testEnv({ DATABASE_URL: testDb.url, LOG_LEVEL: 'info' }),
      PATH: process.env.PATH ?? '',
      ...extra,
    };
    return run(process.execPath, ['--import', 'tsx', 'src/db/seed-admin.ts'], {
      cwd: BACKEND_DIR,
      env,
    }).then(
      ({ stdout, stderr }) => ({ code: 0, stdout, stderr }),
      (error: unknown) => {
        const failure = error as { code?: number; stdout?: string; stderr?: string };
        return {
          code: failure.code ?? 1,
          stdout: failure.stdout ?? '',
          stderr: failure.stderr ?? '',
        };
      },
    );
  }

  it('creates the administrator from the environment, and does nothing the second time', async () => {
    const testDb = await freshDatabase();
    const env = { ADMIN_EMAIL: '  Admin@Example.COM ', ADMIN_PASSWORD: TEMPORARY_PASSWORD };

    const first = await seed(testDb, env);
    const second = await seed(testDb, env);

    expect(first.code).toBe(0);
    expect(first.stdout).toContain('Administrator created');
    expect(second.code).toBe(0);
    expect(second.stdout).toContain('already exists');
    const admins = await testDb.db.select().from(users).where(eq(users.role, 'ADMIN'));
    expect(admins).toHaveLength(1);
    expect(admins[0]).toMatchObject({ email: 'admin@example.com', mustChangePassword: true });
  }, 60_000);

  it('never prints the password', async () => {
    const testDb = await freshDatabase();

    const result = await seed(testDb, {
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD: TEMPORARY_PASSWORD,
    });

    expect(result.stdout + result.stderr).not.toContain(TEMPORARY_PASSWORD);
  }, 60_000);

  it('fails with a clear message when the password is too short, and creates nothing', async () => {
    const testDb = await freshDatabase();

    const result = await seed(testDb, {
      ADMIN_EMAIL: 'admin@example.com',
      ADMIN_PASSWORD: 'too-short',
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('ADMIN_PASSWORD');
    expect(result.stderr).not.toContain('too-short');
    expect(await testDb.db.select().from(users)).toHaveLength(0);
  }, 60_000);

  it('fails when the administrator variables are missing', async () => {
    const testDb = await freshDatabase();

    const result = await seed(testDb, {});

    expect(result.code).toBe(1);
    expect(result.stderr).toContain('ADMIN_EMAIL');
    expect(result.stderr).toContain('ADMIN_PASSWORD');
  }, 60_000);
});
