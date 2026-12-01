import { timingSafeEqual } from 'node:crypto';

import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import type { AppConfiguration } from '../../config/app.config';
import type { AuthConfiguration } from '../../config/auth.config';
import type { RequestWithAuth } from '../interfaces/request-context.interface';

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly configService: ConfigService) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const authCfg = this.configService.getOrThrow<AuthConfiguration>('auth');
    const appCfg = this.configService.getOrThrow<AppConfiguration>('app');

    const cookies = (request.cookies ?? {}) as Record<string, string | undefined>;
    const hasRefreshCookie = Boolean(cookies[authCfg.refreshCookieName]);

    // Only enforce double-submit CSRF when a cookie-based credential is presented
    if (!hasRefreshCookie) {
      return true;
    }

    const origin = request.get('origin');
    if (origin && !appCfg.corsOrigins.includes(origin)) {
      throw new ForbiddenException('Untrusted request origin.');
    }

    const csrfCookie = cookies[authCfg.csrfCookieName];
    const csrfHeader = request.get('x-csrf-token');

    if (!csrfCookie || !csrfHeader) {
      throw new ForbiddenException('Missing CSRF protection token.');
    }

    const cookieBuf = Buffer.from(csrfCookie, 'utf8');
    const headerBuf = Buffer.from(csrfHeader, 'utf8');

    if (cookieBuf.length !== headerBuf.length || !timingSafeEqual(cookieBuf, headerBuf)) {
      throw new ForbiddenException('Invalid CSRF protection token.');
    }

    return true;
  }
}
