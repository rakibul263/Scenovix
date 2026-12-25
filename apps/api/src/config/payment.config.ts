import { randomBytes } from 'node:crypto';

import { registerAs } from '@nestjs/config';
import { AppEnvironment, type PaymentProviderCode } from '@scenovix/shared';

const EPHEMERAL_SANDBOX_SECRET = randomBytes(24).toString('hex');

export interface PaymentConfiguration {
  activeProvider: PaymentProviderCode;
  pendingBookingTtlSeconds: number;
  frontendAppUrl: string;
  stripe: {
    secretKey: string;
    publishableKey: string;
    webhookSecret: string;
    sandbox: boolean;
    configured: boolean;
  };
  sandboxTest: {
    enabled: boolean;
    webhookSecret: string;
  };
}

export const paymentConfig = registerAs('payment', (): PaymentConfiguration => {
  const nodeEnv = process.env.NODE_ENV ?? AppEnvironment.Development;
  const rawProvider = process.env.PAYMENT_PROVIDER?.trim().toLowerCase();

  let activeProvider: PaymentProviderCode =
    nodeEnv === AppEnvironment.Production ? 'none' : 'sandbox_test';

  if (rawProvider === 'stripe' || rawProvider === 'sandbox_test' || rawProvider === 'none') {
    activeProvider = rawProvider;
  }

  const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() ?? '';
  const stripePublishableKey = process.env.STRIPE_PUBLISHABLE_KEY?.trim() ?? '';
  const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? '';
  const stripeConfigured = Boolean(stripeSecretKey);

  const rawTtl = Number(process.env.BOOKING_PENDING_TTL_SECONDS ?? 900);
  const pendingBookingTtlSeconds =
    Number.isFinite(rawTtl) && rawTtl >= 60 ? Math.min(Math.round(rawTtl), 3600) : 900;

  return {
    activeProvider,
    pendingBookingTtlSeconds,
    frontendAppUrl: (process.env.NEXT_PUBLIC_APP_URL?.trim() || 'http://localhost:3000').replace(
      /\/+$/,
      '',
    ),
    stripe: {
      secretKey: stripeSecretKey,
      publishableKey: stripePublishableKey,
      webhookSecret: stripeWebhookSecret,
      sandbox: !stripeSecretKey.startsWith('sk_live_') && !stripeSecretKey.startsWith('rk_live_'),
      configured: stripeConfigured,
    },
    sandboxTest: {
      enabled: nodeEnv !== AppEnvironment.Production && activeProvider === 'sandbox_test',
      webhookSecret: process.env.SANDBOX_PAYMENT_WEBHOOK_SECRET?.trim() || EPHEMERAL_SANDBOX_SECRET,
    },
  };
});
