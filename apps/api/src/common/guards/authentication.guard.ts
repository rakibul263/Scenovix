import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';

import { JwtTokenService } from '../../modules/auth/jwt-token.service';
import { SessionsService } from '../../modules/sessions/sessions.service';
import { UsersService } from '../../modules/users/users.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import type { RequestWithAuth } from '../interfaces/request-context.interface';

@Injectable()
export class AuthenticationGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwtTokenService: JwtTokenService,
    private readonly sessionsService: SessionsService,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') {
      return true;
    }

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAuth>();
    const token = this.extractBearerToken(request);

    if (!token) {
      throw new UnauthorizedException('Authentication token is required.');
    }

    const payload = await this.jwtTokenService.verifyAccessToken(token);
    const activeSession = await this.sessionsService.getActiveSession(
      payload.sessionId,
      payload.sub,
    );

    if (!activeSession) {
      throw new UnauthorizedException('Session has been revoked or expired.');
    }

    const user = await this.usersService.findAuthContextById(
      payload.sub,
      payload.sessionId,
      activeSession.portal,
    );

    if (!user || user.status !== 'ACTIVE' || user.tokenVersion !== payload.tokenVersion) {
      throw new UnauthorizedException('Account is inactive or token version has been invalidated.');
    }

    request.user = user;
    return true;
  }

  private extractBearerToken(request: RequestWithAuth): string | null {
    const authHeader = request.headers.authorization;
    if (!authHeader) {
      return null;
    }

    const [scheme, token] = authHeader.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      return null;
    }

    return token.trim();
  }
}
