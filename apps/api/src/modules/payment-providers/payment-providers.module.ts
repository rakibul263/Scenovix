import { Module } from '@nestjs/common';

import { PaymentProviderRegistryService } from './payment-provider-registry.service';
import { SandboxTestPaymentProvider } from './sandbox-test.provider';
import { SslcommerzPaymentProvider } from './sslcommerz.provider';

@Module({
  providers: [
    SslcommerzPaymentProvider,
    SandboxTestPaymentProvider,
    PaymentProviderRegistryService,
  ],
  exports: [SslcommerzPaymentProvider, SandboxTestPaymentProvider, PaymentProviderRegistryService],
})
export class PaymentProvidersModule {}
