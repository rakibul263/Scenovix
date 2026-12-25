import { Module } from '@nestjs/common';

import { PaymentProviderRegistryService } from './payment-provider-registry.service';
import { SandboxTestPaymentProvider } from './sandbox-test.provider';
import { StripePaymentProvider } from './stripe.provider';

@Module({
  providers: [StripePaymentProvider, SandboxTestPaymentProvider, PaymentProviderRegistryService],
  exports: [StripePaymentProvider, SandboxTestPaymentProvider, PaymentProviderRegistryService],
})
export class PaymentProvidersModule {}
