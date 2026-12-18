import { isUniqueViolation } from '../../db/pg-errors.js';
import { ConflictError } from '../../shared/errors/app-error.js';
import type { UsersRepository } from './users.repository.js';
import type { NewUser, User } from './users.schema.js';

/** What the API exposes about a user. It never includes the password hash. */
export interface PublicUser {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly email: string;
  readonly role: User['role'];
  readonly mustChangePassword: boolean;
}

export function toPublicUser(user: User): PublicUser {
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}

export class EmailAlreadyRegisteredError extends ConflictError {
  constructor() {
    super(
      'EMAIL_ALREADY_REGISTERED',
      'Email already registered',
      'An account with this email already exists.',
    );
  }
}

/** Public interface of the users module. Other modules use this service, never the repository. */
export class UsersService {
  constructor(private readonly repository: UsersRepository) {}

  findById(id: string): Promise<User | undefined> {
    return this.repository.findById(id);
  }

  /** The email must already be normalized (trimmed, lower case). */
  findByEmail(email: string): Promise<User | undefined> {
    return this.repository.findByEmail(email);
  }

  async create(values: NewUser): Promise<User> {
    try {
      return await this.repository.insert(values);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new EmailAlreadyRegisteredError();
      }
      throw error;
    }
  }

  /** Stronger parameters on login: the password is unchanged, so the flags stay as they are. */
  upgradePasswordHash(userId: string, passwordHash: string): Promise<void> {
    return this.repository.updatePasswordHash(userId, passwordHash);
  }

  /** The user chose a new password: the temporary-password flag is cleared. */
  changePassword(userId: string, passwordHash: string): Promise<void> {
    return this.repository.updatePasswordHash(userId, passwordHash, false);
  }

  hasAdmin(): Promise<boolean> {
    return this.repository.existsWithRole('ADMIN');
  }
}
