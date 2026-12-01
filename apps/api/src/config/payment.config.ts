import { randomBytes } from 'node:crypto';

import { registerAs } from '@nestjs/config';
import { AppEnvironment, type PaymentProviderCode } from '@scenovix/shared';

const EPHEMERAL_SANDBOX_SECRET = randomBytes(24).toString('hex');

export interface PaymentConfiguration {
  activeProvider: PaymentProviderCode;
  pendingBookingTtlSeconds: number;
  frontendAppUrl: string;
  sslcommerz: {
    storeId: string;
    storePassword: string;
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

  if (rawProvider === 'sslcommerz' || rawProvider === 'sandbox_test' || rawProvider === 'none') {
    activeProvider = rawProvider;
  }

  const sslStoreId = process.env.SSLCOMMERZ_STORE_ID?.trim() ?? '';
  const sslStorePassword = process.env.SSLCOMMERZ_STORE_PASSWORD?.trim() ?? '';
  const sslConfigured = Boolean(sslStoreId && sslStorePassword);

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
    sslcommerz: {
      storeId: sslStoreId,
      storePassword: sslStorePassword,
      sandbox: process.env.SSLCOMMERZ_SANDBOX?.trim().toLowerCase() !== 'false',
      configured: sslConfigured,
    },
    sandboxTest: {
      enabled: nodeEnv !== AppEnvironment.Production && activeProvider === 'sandbox_test',
      webhookSecret: process.env.SANDBOX_PAYMENT_WEBHOOK_SECRET?.trim() || EPHEMERAL_SANDBOX_SECRET,
    },
  };
});
