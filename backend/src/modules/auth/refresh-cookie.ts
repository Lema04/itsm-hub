import { parse } from 'cookie';
import type { Request, Response } from 'express';

export const REFRESH_COOKIE = 'refresh_token';
/** The cookie is only sent to the authentication endpoints (ADR-029). */
export const REFRESH_COOKIE_PATH = '/api/v1/auth';

function cookieOptions(secure: boolean) {
  return { httpOnly: true, secure, sameSite: 'strict', path: REFRESH_COOKIE_PATH } as const;
}

export function setRefreshCookie(
  response: Response,
  token: string,
  expiresAt: Date,
  secure: boolean,
): void {
  response.cookie(REFRESH_COOKIE, token, { ...cookieOptions(secure), expires: expiresAt });
}

export function clearRefreshCookie(response: Response, secure: boolean): void {
  response.clearCookie(REFRESH_COOKIE, cookieOptions(secure));
}

export function readRefreshCookie(request: Request): string | undefined {
  const header = request.headers.cookie;
  if (!header) {
    return undefined;
  }
  const value = parse(header)[REFRESH_COOKIE];
  return value === undefined || value === '' ? undefined : value;
}
