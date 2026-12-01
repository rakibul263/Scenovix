import { Injectable, InternalServerErrorException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import type { JwtAccessPayload } from '../../common/interfaces/request-context.interface';
import type { AuthConfiguration } from '../../config/auth.config';

@Injectable()
export class JwtTokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private get authCfg(): AuthConfiguration {
    return this.configService.getOrThrow<AuthConfiguration>('auth');
  }

  private getSecret(): string {
    const secret = this.authCfg.jwtAccessSecret;
    if (!secret || secret.length < 32) {
      throw new InternalServerErrorException('JWT_ACCESS_SECRET is not configured.');
    }
    return secret;
  }

  async signAccessToken(input: {
    userId: string;
    sessionId: string;
    tokenVersion: number;
  }): Promise<{ token: string; expiresInSeconds: number }> {
    const cfg = this.authCfg;
    const secret = this.getSecret();

    const payload: JwtAccessPayload = {
      sub: input.userId,
      sessionId: input.sessionId,
      tokenVersion: input.tokenVersion,
    };

    const token = await this.jwtService.signAsync(payload, {
      secret,
      algorithm: 'HS256',
      expiresIn: cfg.accessTokenTtlSeconds,
      issuer: cfg.jwtIssuer,
      audience: cfg.jwtAudience,
    });

    return {
      token,
      expiresInSeconds: cfg.accessTokenTtlSeconds,
    };
  }

  async verifyAccessToken(token: string): Promise<JwtAccessPayload> {
    const cfg = this.authCfg;
    const secret = this.getSecret();

    try {
      const payload = await this.jwtService.verifyAsync<JwtAccessPayload>(token, {
        secret,
        algorithms: ['HS256'],
        issuer: cfg.jwtIssuer,
        audience: cfg.jwtAudience,
        ignoreExpiration: false,
      });

      if (
        !payload ||
        typeof payload.sub !== 'string' ||
        typeof payload.sessionId !== 'string' ||
        typeof payload.tokenVersion !== 'number'
      ) {
        throw new UnauthorizedException('Malformed access token payload.');
      }

      return payload;
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      throw new UnauthorizedException('Invalid or expired access token.');
    }
  }
}
