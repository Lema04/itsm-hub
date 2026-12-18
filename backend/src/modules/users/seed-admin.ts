import type { PasswordHasher } from '../auth/password-hasher.js';
import type { UsersService } from './users.service.js';

export interface SeedAdminInput {
  readonly email: string;
  readonly password: string;
  readonly firstName: string;
  readonly lastName: string;
}

/**
 * Creates the first administrator (USR-0). It does nothing when an administrator already exists,
 * so it can be run on every deployment. The account must change its password on first login.
 */
export async function seedAdmin(
  deps: { users: UsersService; hasher: PasswordHasher },
  input: SeedAdminInput,
): Promise<'created' | 'already-exists'> {
  if (await deps.users.hasAdmin()) {
    return 'already-exists';
  }

  await deps.users.create({
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email,
    passwordHash: await deps.hasher.hash(input.password),
    role: 'ADMIN',
    mustChangePassword: true,
  });
  return 'created';
}
