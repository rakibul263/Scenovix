import { API_DEFAULT_PORT, API_DEFAULT_PREFIX, AppEnvironment } from '@scenovix/shared';
import { z } from 'zod';

/**
 * Backend environment variable schema.
 *
 * Validates Phase 1-3 configuration on boot. In production, JWT signing secrets
 * are strictly required and wildcard CORS origins are forbidden.
 */
export const backendEnvSchema = z
  .object({
    NODE_ENV: z.nativeEnum(AppEnvironment).default(AppEnvironment.Development),
    API_PORT: z.coerce.number().int().min(1).max(65535).default(API_DEFAULT_PORT),
    API_PREFIX: z
      .string()
      .trim()
      .min(1)
      .transform((value) => value.replace(/^\/+|\/+$/g, ''))
      .default(API_DEFAULT_PREFIX),
    API_URL: z.string().url().default(`http://localhost:${API_DEFAULT_PORT}`),
    CORS_ORIGIN: z.string().trim().min(1).default('http://localhost:3000'),

    // Phase 2 Database
    DATABASE_URL: z.string().optional(),
    DATABASE_URL_DIRECT: z.string().optional(),

    // Phase 3 Authentication & Cookies
    JWT_ACCESS_SECRET: z.string().min(32).optional(),
    JWT_REFRESH_SECRET: z.string().min(32).optional(),
    JWT_ACCESS_EXPIRES_IN_SECONDS: z.coerce.number().int().min(60).max(900).default(600),
    JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().min(1).max(30).default(7),
    JWT_ISSUER: z.string().trim().min(1).default('scenovix-api'),
    JWT_AUDIENCE: z.string().trim().min(1).default('scenovix-clients'),
    COOKIE_DOMAIN: z.string().trim().optional(),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    AUTH_COOKIE_SECURE: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === 'true')),

    // Optional future infrastructure
    REDIS_URL: z.string().optional(),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.string().optional(),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),

    // Phase 10 Booking & Payment Configuration
    NEXT_PUBLIC_APP_URL: z.string().url().optional(),
    PAYMENT_PROVIDER: z.enum(['stripe', 'sandbox_test', 'none']).optional(),
    BOOKING_PENDING_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
    STRIPE_SECRET_KEY: z.string().optional(),
    STRIPE_PUBLISHABLE_KEY: z.string().optional(),
    STRIPE_WEBHOOK_SECRET: z.string().optional(),
    SANDBOX_PAYMENT_WEBHOOK_SECRET: z.string().optional(),

    // Phase 12 Digital Ticket QR Cryptography (optional explicit overrides; otherwise derived)
    TICKET_QR_HMAC_SECRET: z.string().min(32).optional(),
    TICKET_QR_ENCRYPTION_SECRET: z.string().min(32).optional(),

    // Phase 15-16 Background Workers & Storage Controls
    ENABLE_BACKGROUND_WORKERS: z.enum(['true', 'false']).optional(),
    MEDIA_UPLOAD_DIR: z.string().trim().optional(),
    CLOUDINARY_CLOUD_NAME: z.string().trim().optional(),
    CLOUDINARY_API_KEY: z.string().trim().optional(),
    CLOUDINARY_API_SECRET: z.string().trim().optional(),
    CLOUDINARY_UPLOAD_FOLDER: z.string().trim().optional(),
  })
  .superRefine((env, ctx) => {
    const hasAnyCloudinary = Boolean(
      env.CLOUDINARY_CLOUD_NAME || env.CLOUDINARY_API_KEY || env.CLOUDINARY_API_SECRET,
    );
    const hasAllCloudinary = Boolean(
      env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET,
    );
    if (hasAnyCloudinary && !hasAllCloudinary) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CLOUDINARY_CLOUD_NAME'],
        message:
          'CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET must all be set together.',
      });
    }
    const origins = env.CORS_ORIGIN.split(',').map((o) => o.trim());
    if (origins.includes('*')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CORS_ORIGIN'],
        message: 'Wildcard (*) CORS origin is forbidden when credentialed cookies are enabled.',
      });
    }

    if (env.NODE_ENV === AppEnvironment.Production) {
      if (!env.DATABASE_URL?.trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['DATABASE_URL'],
          message: 'DATABASE_URL is required in production.',
        });
      }
      if (env.PAYMENT_PROVIDER === 'sandbox_test') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['PAYMENT_PROVIDER'],
          message: 'PAYMENT_PROVIDER=sandbox_test is forbidden in production.',
        });
      }
      if (
        env.PAYMENT_PROVIDER === 'stripe' &&
        (!env.STRIPE_SECRET_KEY?.trim() || !env.STRIPE_WEBHOOK_SECRET?.trim())
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['STRIPE_SECRET_KEY'],
          message:
            'STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET are required when PAYMENT_PROVIDER=stripe in production.',
        });
      }
      if (!env.JWT_ACCESS_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_ACCESS_SECRET'],
          message: 'JWT_ACCESS_SECRET (minimum 32 chars) is required in production.',
        });
      }
      if (!env.JWT_REFRESH_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_REFRESH_SECRET'],
          message: 'JWT_REFRESH_SECRET (minimum 32 chars) is required in production.',
        });
      }
      if (!env.TICKET_QR_HMAC_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['TICKET_QR_HMAC_SECRET'],
          message: 'TICKET_QR_HMAC_SECRET (minimum 32 chars) is required in production.',
        });
      }
      if (!env.TICKET_QR_ENCRYPTION_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['TICKET_QR_ENCRYPTION_SECRET'],
          message: 'TICKET_QR_ENCRYPTION_SECRET (minimum 32 chars) is required in production.',
        });
      }
    }
  });

export type BackendEnv = z.infer<typeof backendEnvSchema>;

export function validateBackendEnv(rawEnv: Record<string, unknown>): BackendEnv {
  const result = backendEnvSchema.safeParse(rawEnv);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Backend environment validation failed: ${details}`);
  }

  return result.data;
}
