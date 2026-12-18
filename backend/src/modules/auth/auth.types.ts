import type { User } from '../users/users.schema.js';

export interface AuthContext {
  readonly user: User;
}

declare global {
  // Express documents this global namespace as the way to add properties to its Request type.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Set by the authentication middleware. */
      auth?: AuthContext;
    }
  }
}
