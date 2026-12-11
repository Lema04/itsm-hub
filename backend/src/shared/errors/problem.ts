import type { AppError } from './app-error.js';

export interface ProblemDetails {
  readonly type: string;
  readonly title: string;
  readonly status: number;
  readonly detail?: string;
  readonly code: string;
  readonly requestId?: string;
  readonly [extension: string]: unknown;
}

/** Problem type identifier. A URN is used so it does not depend on a domain (ADR-027). */
export function problemType(code: string): string {
  return `urn:itsm-hub:problem:${code.toLowerCase().replaceAll('_', '-')}`;
}

export function toProblemDetails(error: AppError, requestId?: string): ProblemDetails {
  return {
    type: problemType(error.code),
    title: error.title,
    status: error.status,
    ...(error.detail !== undefined && { detail: error.detail }),
    code: error.code,
    ...(requestId !== undefined && { requestId }),
    ...error.extensions,
  };
}
