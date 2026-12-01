import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';

import { JwtTokenService } from './jwt-token.service';

describe('JwtTokenService', () => {
  const jwtService = new JwtService();
  const configService = new ConfigService({
    auth: {
      jwtAccessSecret: 'test-jwt-access-secret-minimum-32-characters-long',
      jwtRefreshSecret: 'test-jwt-refresh-secret-minimum-32-characters-long',
      accessTokenTtlSeconds: 600,
      refreshTokenTtlDays: 7,
      jwtIssuer: 'scenovix-api',
      jwtAudience: 'scenovix-clients',
      cookieSameSite: 'lax',
      cookieSecure: false,
      refreshCookieName: 'scenovix_refresh_token',
      csrfCookieName: 'scenovix_csrf_token',
      cookiePath: '/api/v1/auth',
      maxFailedLoginAttempts: 5,
      lockoutDurationMinutes: 15,
      passwordResetTtlMinutes: 30,
      emailVerificationTtlHours: 24,
    },
  });

  const tokenService = new JwtTokenService(jwtService, configService);

  it('signs and verifies HS256 access tokens with minimal claims', async () => {
    const issued = await tokenService.signAccessToken({
      userId: '11111111-1111-4111-8111-111111111111',
      sessionId: '22222222-2222-4222-8222-222222222222',
      tokenVersion: 1,
    });

    const verified = await tokenService.verifyAccessToken(issued.token);
    expect(verified.sub).toBe('11111111-1111-4111-8111-111111111111');
    expect(verified.sessionId).toBe('22222222-2222-4222-8222-222222222222');
    expect(verified.tokenVersion).toBe(1);
    expect(verified.iss).toBe('scenovix-api');
    expect(verified.aud).toBe('scenovix-clients');
  });

  it('rejects expired access tokens', async () => {
    const expiredToken = await jwtService.signAsync(
      {
        sub: '11111111-1111-4111-8111-111111111111',
        sessionId: '22222222-2222-4222-8222-222222222222',
        tokenVersion: 1,
      },
      {
        secret: 'test-jwt-access-secret-minimum-32-characters-long',
        algorithm: 'HS256',
        expiresIn: -10,
        issuer: 'scenovix-api',
        audience: 'scenovix-clients',
      },
    );

    await expect(tokenService.verifyAccessToken(expiredToken)).rejects.toThrow(
      'Invalid or expired access token.',
    );
  });

  it('rejects tokens with tampered signature or wrong issuer', async () => {
    const wrongIssuerToken = await jwtService.signAsync(
      {
        sub: '11111111-1111-4111-8111-111111111111',
        sessionId: '22222222-2222-4222-8222-222222222222',
        tokenVersion: 1,
      },
      {
        secret: 'test-jwt-access-secret-minimum-32-characters-long',
        algorithm: 'HS256',
        expiresIn: 600,
        issuer: 'malicious-issuer',
        audience: 'scenovix-clients',
      },
    );

    await expect(tokenService.verifyAccessToken(wrongIssuerToken)).rejects.toThrow(
      'Invalid or expired access token.',
    );
  });
});
