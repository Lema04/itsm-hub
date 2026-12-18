import type { Request, RequestHandler, Response } from 'express';
import type { Config } from '../../config/env.js';
import { parse } from '../../shared/validation/parse.js';
import { toPublicUser } from '../users/users.service.js';
import { changePasswordSchema, loginSchema, registerSchema } from './auth.schemas.js';
import { getAuthenticatedUser } from './auth.middleware.js';
import type { AuthService, AuthenticatedSession, SessionTokens } from './auth.service.js';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from './refresh-cookie.js';

export class AuthController {
  private readonly secureCookies: boolean;

  constructor(
    private readonly service: AuthService,
    config: Pick<Config, 'nodeEnv'>,
  ) {
    this.secureCookies = config.nodeEnv === 'production';
  }

  register: RequestHandler = async (request, response) => {
    const user = await this.service.register(parse(registerSchema, request.body));
    response.status(201).json({ user });
  };

  login: RequestHandler = async (request, response) => {
    const { email, password } = parse(loginSchema, request.body);
    const session = await this.service.login(email, password);
    this.sendSession(response, session);
  };

  refresh: RequestHandler = async (request, response) => {
    const session = await this.service.refresh(readRefreshCookie(request));
    this.sendSession(response, session);
  };

  logout: RequestHandler = async (request, response) => {
    await this.service.logout(readRefreshCookie(request));
    clearRefreshCookie(response, this.secureCookies);
    response.status(204).end();
  };

  me: RequestHandler = (request, response) => {
    response.json({ user: toPublicUser(getAuthenticatedUser(request)) });
  };

  changePassword: RequestHandler = async (request: Request, response) => {
    const { currentPassword, newPassword } = parse(changePasswordSchema, request.body);
    const session = await this.service.changePassword(
      getAuthenticatedUser(request),
      currentPassword,
      newPassword,
    );
    this.sendSession(response, session);
  };

  private sendSession(response: Response, session: SessionTokens | AuthenticatedSession): void {
    setRefreshCookie(
      response,
      session.refresh.token,
      session.refresh.expiresAt,
      this.secureCookies,
    );
    response.json({
      accessToken: session.accessToken,
      tokenType: 'Bearer',
      expiresIn: session.expiresInSeconds,
      ...('user' in session && { user: session.user }),
    });
  }
}
