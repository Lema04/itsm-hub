export interface AppErrorOptions {
  readonly status: number;
  readonly code: string;
  readonly title: string;
  readonly detail?: string;
  readonly extensions?: Readonly<Record<string, unknown>>;
  /** HTTP headers to send with the error response (for example Retry-After). */
  readonly headers?: Readonly<Record<string, string>>;
  readonly cause?: unknown;
}

/**
 * Base class for every error the application raises on purpose.
 * The error handler turns it into an RFC 9457 Problem Details response.
 */
export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly title: string;
  readonly detail: string | undefined;
  readonly extensions: Readonly<Record<string, unknown>>;
  readonly headers: Readonly<Record<string, string>>;

  constructor(options: AppErrorOptions) {
    super(options.detail ?? options.title, { cause: options.cause });
    this.name = new.target.name;
    this.status = options.status;
    this.code = options.code;
    this.title = options.title;
    this.detail = options.detail;
    this.extensions = options.extensions ?? {};
    this.headers = options.headers ?? {};
  }
}

export interface FieldError {
  readonly field: string;
  readonly message: string;
  readonly code: string;
}

export class ValidationError extends AppError {
  constructor(errors: readonly FieldError[]) {
    super({
      status: 400,
      code: 'VALIDATION_ERROR',
      title: 'Validation failed',
      detail: 'One or more fields are invalid.',
      extensions: { errors },
    });
  }
}

export class BadRequestError extends AppError {
  constructor(code: string, title: string, detail?: string) {
    super({ status: 400, code, title, ...(detail !== undefined && { detail }) });
  }
}

export class NotFoundError extends AppError {
  constructor(detail = 'The requested resource does not exist.') {
    super({ status: 404, code: 'NOT_FOUND', title: 'Resource not found', detail });
  }
}

export class UnauthorizedError extends AppError {
  constructor(code: string, detail: string) {
    super({
      status: 401,
      code,
      title: 'Authentication required',
      detail,
      headers: { 'WWW-Authenticate': 'Bearer' },
    });
  }
}

export class ForbiddenError extends AppError {
  constructor(code = 'FORBIDDEN', detail = 'You do not have permission to perform this action.') {
    super({ status: 403, code, title: 'Forbidden', detail });
  }
}

export class ConflictError extends AppError {
  constructor(code: string, title: string, detail?: string) {
    super({ status: 409, code, title, ...(detail !== undefined && { detail }) });
  }
}

export class UnprocessableError extends AppError {
  constructor(code: string, title: string, detail?: string) {
    super({ status: 422, code, title, ...(detail !== undefined && { detail }) });
  }
}

export class TooManyRequestsError extends AppError {
  constructor(retryAfterSeconds: number) {
    super({
      status: 429,
      code: 'TOO_MANY_REQUESTS',
      title: 'Too many requests',
      detail: 'Too many requests. Try again later.',
      headers: { 'Retry-After': String(retryAfterSeconds) },
    });
  }
}
