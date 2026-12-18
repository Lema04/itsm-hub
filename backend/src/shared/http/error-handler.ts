import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError, BadRequestError, NotFoundError } from '../errors/app-error.js';
import { toProblemDetails } from '../errors/problem.js';

interface HttpLikeError {
  readonly status?: unknown;
  readonly type?: unknown;
}

function isHttpLikeError(error: unknown): error is HttpLikeError {
  return typeof error === 'object' && error !== null;
}

/** Maps any thrown value to an AppError. Unknown errors never leak their message. */
function toAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  if (isHttpLikeError(error)) {
    if (error.type === 'entity.parse.failed') {
      return new BadRequestError(
        'MALFORMED_JSON',
        'Malformed JSON',
        'The request body is not valid JSON.',
      );
    }
    if (error.type === 'entity.too.large') {
      return new AppError({
        status: 413,
        code: 'PAYLOAD_TOO_LARGE',
        title: 'Payload too large',
        detail: 'The request body exceeds the allowed size.',
      });
    }
    if (typeof error.status === 'number' && error.status >= 400 && error.status < 500) {
      return new BadRequestError('BAD_REQUEST', 'Bad request');
    }
  }

  return new AppError({
    status: 500,
    code: 'INTERNAL_ERROR',
    title: 'Internal server error',
    detail: 'An unexpected error occurred.',
    cause: error,
  });
}

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new NotFoundError());
};

/** Single place where errors become responses (ADR-025). Must be registered last. */
export function createErrorHandler(): ErrorRequestHandler {
  return (error: unknown, req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    const appError = toAppError(error);
    const requestId = typeof req.id === 'string' ? req.id : undefined;

    if (appError.status >= 500) {
      req.log.error({ err: error }, 'Unhandled error');
    }

    res.set(appError.headers);
    res
      .status(appError.status)
      .type('application/problem+json')
      .json(toProblemDetails(appError, requestId));
  };
}
