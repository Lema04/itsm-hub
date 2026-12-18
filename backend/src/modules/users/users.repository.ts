import { eq } from 'drizzle-orm';
import type { Database } from '../../db/client.js';
import { users, type NewUser, type User } from './users.schema.js';

export class UsersRepository {
  constructor(private readonly db: Database) {}

  async findById(id: string): Promise<User | undefined> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return row;
  }

  /** The email must already be normalized (trimmed, lower case). */
  async findByEmail(email: string): Promise<User | undefined> {
    const [row] = await this.db.select().from(users).where(eq(users.email, email)).limit(1);
    return row;
  }

  async insert(values: NewUser): Promise<User> {
    const [row] = await this.db.insert(users).values(values).returning();
    if (!row) {
      throw new Error('The user was not stored.');
    }
    return row;
  }

  async updatePasswordHash(
    id: string,
    passwordHash: string,
    mustChangePassword?: boolean,
  ): Promise<void> {
    await this.db
      .update(users)
      .set({ passwordHash, ...(mustChangePassword !== undefined && { mustChangePassword }) })
      .where(eq(users.id, id));
  }

  async existsWithRole(role: User['role']): Promise<boolean> {
    const [row] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.role, role))
      .limit(1);
    return row !== undefined;
  }
}
