import { createHash } from 'node:crypto';

import { ConfigService } from '@nestjs/config';
import {
  addMinorUnits,
  computePercentageMinorUnits,
  decimalAmountsEqual,
  formatMinorUnitsToDecimal,
  parseDecimalToMinorUnits,
  subtractMinorUnits,
} from '@scenovix/shared';

import { SslcommerzPaymentProvider } from '../payment-providers/sslcommerz.provider';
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

  it('verifies official SSLCOMMERZ MD5 verify_sign / verify_key signatures and rejects tampered payloads', () => {
    const storePassword = 'ssl_test_password_123';
    const mockConfig = {
      getOrThrow: () => ({
        sslcommerz: {
          storeId: 'testbox',
          storePassword,
          sandbox: true,
          configured: true,
        },
      }),
    } as unknown as ConfigService;

    const provider = new SslcommerzPaymentProvider(mockConfig);
    const md5Passwd = createHash('md5').update(storePassword, 'utf8').digest('hex');

    const payload: Record<string, unknown> = {
      tran_id: 'SCXTX-123',
      amount: '44.00',
      currency: 'BDT',
      status: 'VALID',
      val_id: 'VAL-999',
      verify_key: 'amount,currency,status,tran_id,val_id',
    };

    const sortedKeys = ['amount', 'currency', 'status', 'store_passwd', 'tran_id', 'val_id'];
    const rawStr = sortedKeys
      .map((k) => `${k}=${k === 'store_passwd' ? md5Passwd : String(payload[k])}`)
      .join('&');
    payload.verify_sign = createHash('md5').update(rawStr, 'utf8').digest('hex');

    expect(provider.verifyWebhookSignature(payload).valid).toBe(true);

    // Tamper amount without updating verify_sign -> rejected!
    const tampered = { ...payload, amount: '1.00' };
    expect(provider.verifyWebhookSignature(tampered).valid).toBe(false);

    // Missing signature -> rejected!
    expect(provider.verifyWebhookSignature({ tran_id: 'SCXTX-123' }).valid).toBe(false);
  });
});
