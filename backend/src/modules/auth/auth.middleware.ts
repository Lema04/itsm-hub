import type { Request, RequestHandler } from 'express';
import { ForbiddenError, UnauthorizedError } from '../../shared/errors/app-error.js';
import type { User } from '../users/users.schema.js';
import type { UsersService } from '../users/users.service.js';
import type { AccessTokenService } from './access-token.service.js';
import './auth.types.js';

export interface AuthMiddleware {
  /** Requires a valid session. Users that must change their password are rejected. */
  readonly requireAuth: RequestHandler;
  /** Like requireAuth, but lets users that must change their password through. */
  readonly requireAuthAllowingPasswordChange: RequestHandler;
  /** Requires one of the roles. It must run after requireAuth. */
  readonly requireRole: (...roles: readonly User['role'][]) => RequestHandler;
}

function bearerToken(request: Request): string | undefined {
  const [scheme, token, ...rest] = (request.get('authorization') ?? '').split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length > 0) {
    return undefined;
  }
  return token;
}

/** The authenticated user of the current request. Throws when the route is not protected. */
export function getAuthenticatedUser(request: Request): User {
  if (!request.auth) {
    throw new UnauthorizedError('UNAUTHENTICATED', 'Authentication is required.');
  }
  return request.auth.user;
}

export function createAuthMiddleware(deps: {
  accessTokens: AccessTokenService;
  users: Pick<UsersService, 'findById'>;
}): AuthMiddleware {
  const authenticate =
    (allowPasswordChangeRequired: boolean): RequestHandler =>
    async (request, _response, next) => {
      const token = bearerToken(request);
      const userId = token === undefined ? undefined : await deps.accessTokens.verify(token);
      // The role and the active flag are read on every request, so a deactivation takes effect at once.
      const user = userId === undefined ? undefined : await deps.users.findById(userId);

      if (!user?.isActive) {
        throw new UnauthorizedError('UNAUTHENTICATED', 'A valid access token is required.');
      }
      if (user.mustChangePassword && !allowPasswordChangeRequired) {
        throw new ForbiddenError(
          'PASSWORD_CHANGE_REQUIRED',
          'You must change your password before continuing.',
        );
      }

      request.auth = { user };
      next();
    };

  return {
    requireAuth: authenticate(false),
    requireAuthAllowingPasswordChange: authenticate(true),
    requireRole:
      (...roles) =>
      (request, _response, next) => {
        const user = getAuthenticatedUser(request);
        if (!roles.includes(user.role)) {
          throw new ForbiddenError();
        }
        next();
      },
  };
}
