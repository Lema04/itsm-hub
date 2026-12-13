import { randomUUID } from 'node:crypto';
import type { NewUser } from '../../modules/users/users.schema.js';

/** A valid user with a unique email. Override only what the test cares about. */
export function buildUser(overrides: Partial<NewUser> = {}): NewUser {
  return {
    firstName: 'Ana',
    lastName: 'García',
    email: `ana.${randomUUID()}@example.com`,
    passwordHash: '$argon2id$placeholder',
    role: 'REQUESTER',
    ...overrides,
  };
}
