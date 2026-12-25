import { ConfigService } from '@nestjs/config';
import {
  addMinorUnits,
  computePercentageMinorUnits,
  decimalAmountsEqual,
  formatMinorUnitsToDecimal,
  parseDecimalToMinorUnits,
  subtractMinorUnits,
} from '@scenovix/shared';

import { StripePaymentProvider } from '../payment-providers/stripe.provider';
import { PaymentStateMachineService } from '../payments/payment-state-machine.service';
import { BookingStateMachineService } from './booking-state-machine.service';

describe('Phase 10 Booking & Payment Domain Logic', () => {
  it('performs exact integer minor-unit monetary arithmetic without floating-point drift', () => {
    // Classic IEEE-754 danger cases: 0.1 + 0.2, 19.99 * 3, percentage half-up rounding
    const sum = addMinorUnits(parseDecimalToMinorUnits('0.10'), parseDecimalToMinorUnits('0.20'));
    expect(formatMinorUnitsToDecimal(sum)).toBe('0.30');

    const threeTickets = parseDecimalToMinorUnits('19.99') * 3n;
    expect(formatMinorUnitsToDecimal(threeTickets)).toBe('59.97');

    // 15% of 37.50 -> 5.625 -> half-up to 5.63
    const discount = computePercentageMinorUnits(parseDecimalToMinorUnits('37.50'), '15.00');
    expect(formatMinorUnitsToDecimal(discount)).toBe('5.63');

    const net = subtractMinorUnits(parseDecimalToMinorUnits('37.50'), discount);
    expect(formatMinorUnitsToDecimal(net)).toBe('31.87');

    expect(decimalAmountsEqual('59.9700', '59.97')).toBe(true);
    expect(decimalAmountsEqual('59.97', '59.98')).toBe(false);
  });

  it('enforces valid booking status transitions and rejects invalid client jumps', () => {
    const machine = new BookingStateMachineService();

    expect(machine.canTransition(null, 'PENDING')).toBe(true);
    expect(machine.canTransition(null, 'CONFIRMED')).toBe(false);
    expect(machine.canTransition('PENDING', 'CONFIRMED')).toBe(true);
    expect(machine.canTransition('PENDING', 'EXPIRED')).toBe(true);
    expect(machine.canTransition('PENDING', 'CANCELLED')).toBe(true);
    expect(machine.canTransition('EXPIRED', 'CONFIRMED')).toBe(true);
    expect(machine.canTransition('CONFIRMED', 'REFUND_PENDING')).toBe(true);
    expect(machine.canTransition('REFUND_PENDING', 'REFUNDED')).toBe(true);
    expect(machine.canTransition('REFUND_PENDING', 'PARTIALLY_REFUNDED')).toBe(true);
    expect(machine.canTransition('CANCELLED', 'CONFIRMED')).toBe(false);
    expect(machine.canTransition('REFUNDED', 'CONFIRMED')).toBe(false);

    expect(() => machine.assertCanTransition('CANCELLED', 'CONFIRMED', 'SCX-TEST-01')).toThrow();
  });

  it('enforces valid payment state machine transitions', () => {
    const machine = new PaymentStateMachineService();

    expect(machine.canTransition(null, 'PENDING')).toBe(true);
    expect(machine.canTransition('PENDING', 'PROCESSING')).toBe(true);
    expect(machine.canTransition('PROCESSING', 'PAID')).toBe(true);
    expect(machine.canTransition('PROCESSING', 'FAILED')).toBe(true);
    expect(machine.canTransition('PAID', 'REFUND_PENDING')).toBe(true);
    expect(machine.canTransition('REFUND_PENDING', 'REFUNDED')).toBe(true);
    expect(machine.canTransition('FAILED', 'PAID')).toBe(false);
    expect(machine.canTransition('CANCELLED', 'PAID')).toBe(false);
  });

  it('verifies Stripe-Signature HMAC webhooks with rawBody, rejects tampering/stale timestamps, and parses checkout events', () => {
    const mockConfig = {
      getOrThrow: () => ({
        stripe: {
          secretKey: 'sk_test_mock_scenovix_key',
          publishableKey: 'pk_test_mock_scenovix_key',
          webhookSecret: 'whsec_test_scenovix_secret_12345',
          sandbox: true,
          configured: true,
        },
      }),
    } as unknown as ConfigService;

    const provider = new StripePaymentProvider(mockConfig);
    expect(provider.isSandbox).toBe(true);
    expect(provider.isConfigured()).toBe(true);

    const payload: Record<string, unknown> = {
      id: 'evt_test_123456',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_test_session_001',
          object: 'checkout.session',
          client_reference_id: 'SCXTX-123',
          payment_intent: 'pi_test_999',
          payment_status: 'paid',
          status: 'complete',
          amount_total: 4400,
          currency: 'usd',
          metadata: {
            transactionReference: 'SCXTX-123',
          },
        },
      },
    };
    const rawBody = JSON.stringify(payload);
    const sigHeader = provider.signWebhookPayload(rawBody);

    expect(
      provider.verifyWebhookSignature(payload, { 'stripe-signature': sigHeader }, rawBody).valid,
    ).toBe(true);

    // Tampered raw body -> rejected!
    const tamperedBody = rawBody.replace('4400', '100');
    expect(
      provider.verifyWebhookSignature(payload, { 'stripe-signature': sigHeader }, tamperedBody)
        .valid,
    ).toBe(false);

    // Stale timestamp outside 5-minute tolerance -> rejected!
    const staleSig = provider.signWebhookPayload(rawBody, Math.floor(Date.now() / 1000) - 600);
    expect(
      provider.verifyWebhookSignature(payload, { 'stripe-signature': staleSig }, rawBody).valid,
    ).toBe(false);

    // Missing rawBody or header -> rejected!
    expect(provider.verifyWebhookSignature(payload, { 'stripe-signature': sigHeader }).valid).toBe(
      false,
    );
    expect(provider.verifyWebhookSignature(payload, {}, rawBody).valid).toBe(false);

    const parsed = provider.parseWebhookEvent(payload);
    expect(parsed.eventKey).toBe('evt_test_123456');
    expect(parsed.providerReference).toBe('SCXTX-123');
    expect(parsed.valId).toBe('cs_test_session_001');
    expect(parsed.bankTransactionId).toBe('pi_test_999');
    expect(parsed.statusHint).toBe('SUCCESS');
    expect(parsed.reportedAmount).toBe('44.00');
    expect(parsed.reportedCurrency).toBe('USD');
  });
});
