import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  BookingErrorCode,
  type CheckoutOptionsDto,
  type PaymentProviderCode,
} from '@scenovix/shared';

import type { PaymentConfiguration } from '../../config/payment.config';
import type { PaymentGatewayAdapter } from './payment-provider.interface';
import { SandboxTestPaymentProvider } from './sandbox-test.provider';
import { SslcommerzPaymentProvider } from './sslcommerz.provider';

@Injectable()
export class PaymentProviderRegistryService {
  constructor(
    private readonly configService: ConfigService,
    private readonly sslcommerzProvider: SslcommerzPaymentProvider,
    private readonly sandboxProvider: SandboxTestPaymentProvider,
  ) {}

  getActiveProviderCode(): PaymentProviderCode {
    return this.configService.getOrThrow<PaymentConfiguration>('payment').activeProvider;
  }

  getAdapter(code?: string): PaymentGatewayAdapter | null {
    const target = (code?.trim().toLowerCase() ||
      this.getActiveProviderCode()) as PaymentProviderCode;
    if (target === 'sslcommerz') {
      return this.sslcommerzProvider;
    }
    if (target === 'sandbox_test') {
      return this.sandboxProvider;
    }
    return null;
  }

  getActiveConfiguredAdapterOrThrow(): PaymentGatewayAdapter {
    const code = this.getActiveProviderCode();
    const adapter = this.getAdapter(code);
    if (!adapter || !adapter.isConfigured()) {
      throw new ServiceUnavailableException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message:
          code === 'none'
            ? 'Online payment processing is currently disabled.'
            : `Payment gateway (${code}) credentials are not configured.`,
      });
    }
    return adapter;
  }

  getCheckoutOptions(): CheckoutOptionsDto {
    const code = this.getActiveProviderCode();
    const adapter = this.getAdapter(code);

    if (!adapter || !adapter.isConfigured()) {
      return {
        configured: false,
        activeProvider: 'none',
        providerLabel: 'No Online Gateway Configured',
        isSandboxMode: false,
        supportedMethods: [],
        notice:
          'Online payment gateway credentials are not currently active. You cannot submit payment until an authorized gateway is configured.',
      };
    }

    return {
      configured: true,
      activeProvider: adapter.providerCode,
      providerLabel: adapter.displayName,
      isSandboxMode: adapter.isSandbox,
      supportedMethods: adapter.getSupportedMethods(),
      notice: adapter.isSandbox ? 'Sandbox test mode active: no real money will be charged.' : null,
    };
  }
}
