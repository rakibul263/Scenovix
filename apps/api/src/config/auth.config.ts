import { registerAs } from '@nestjs/config';

export interface AuthConfiguration {
  jwtAccessSecret: string;
  jwtRefreshSecret: string;
  accessTokenTtlSeconds: number;
  refreshTokenTtlDays: number;
  jwtIssuer: string;
  jwtAudience: string;
  cookieDomain?: string;
  cookieSameSite: 'lax' | 'strict' | 'none';
  cookieSecure: boolean;
  refreshCookieName: string;
  csrfCookieName: string;
  cookiePath: string;
  maxFailedLoginAttempts: number;
  lockoutDurationMinutes: number;
  passwordResetTtlMinutes: number;
  emailVerificationTtlHours: number;
}

export const authConfig = registerAs('auth', (): AuthConfiguration => {
  const isProd = process.env.NODE_ENV === 'production';
  const accessSecret = process.env.JWT_ACCESS_SECRET?.trim() ?? '';
  const refreshSecret = process.env.JWT_REFRESH_SECRET?.trim() ?? '';
  const cookieDomain = process.env.COOKIE_DOMAIN?.trim() || undefined;
  const sameSiteRaw = process.env.COOKIE_SAME_SITE?.trim();
  const cookieSameSite: 'lax' | 'strict' | 'none' =
    sameSiteRaw === 'strict' || sameSiteRaw === 'none' ? sameSiteRaw : 'lax';
  const cookieSecure =
    process.env.AUTH_COOKIE_SECURE !== undefined
      ? process.env.AUTH_COOKIE_SECURE === 'true'
      : isProd;

  return {
    jwtAccessSecret: accessSecret,
    jwtRefreshSecret: refreshSecret,
    accessTokenTtlSeconds: Number(process.env.JWT_ACCESS_EXPIRES_IN_SECONDS ?? 600),
    refreshTokenTtlDays: Number(process.env.JWT_REFRESH_EXPIRES_DAYS ?? 7),
    jwtIssuer: process.env.JWT_ISSUER?.trim() || 'scenovix-api',
    jwtAudience: process.env.JWT_AUDIENCE?.trim() || 'scenovix-clients',
    cookieDomain,
    cookieSameSite,
    cookieSecure,
    refreshCookieName: 'scenovix_refresh_token',
    csrfCookieName: 'scenovix_csrf_token',
    cookiePath: `/${(process.env.API_PREFIX ?? 'api/v1').replace(/^\/+|\/+$/g, '')}/auth`,
    maxFailedLoginAttempts: 5,
    lockoutDurationMinutes: 15,
    passwordResetTtlMinutes: 30,
    emailVerificationTtlHours: 24,
  };
});
