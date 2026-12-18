import type { RequestHandler } from 'express';
import { ForbiddenError } from '../../shared/errors/app-error.js';

/**
 * CSRF protection for the endpoints that authenticate with the refresh cookie.
 * Browsers always send Origin on cross-origin POST requests, so a request that comes from
 * another site is rejected. Requests without Origin (non-browser clients) are not a CSRF risk.
 */
export function createOriginCheck(appOrigin: string): RequestHandler {
  return (request, _response, next) => {
    const origin = request.get('origin');
    if (origin !== undefined && origin !== appOrigin) {
      next(new ForbiddenError('ORIGIN_NOT_ALLOWED', 'The request origin is not allowed.'));
      return;
    }
    next();
  };
}
