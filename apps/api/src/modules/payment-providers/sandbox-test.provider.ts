import { createHmac, timingSafeEqual } from 'node:crypto';

import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type AvailablePaymentMethodDto,
  BookingErrorCode,
  type PaymentProviderCode,
} from '@scenovix/shared';

import type { PaymentConfiguration } from '../../config/payment.config';
import type {
  PaymentGatewayAdapter,
  ProviderInitiatePaymentInput,
  ProviderInitiatePaymentResult,
  ProviderParsedWebhookEvent,
  ProviderRefundInput,
  ProviderRefundResult,
  ProviderVerifyPaymentInput,
  ProviderVerifyPaymentResult,
  ProviderWebhookCheckResult,
} from './payment-provider.interface';

export interface SandboxTransactionState {
  providerReference: string;
  amount: string;
  currency: string;
  status: 'PROCESSING' | 'PAID' | 'FAILED' | 'CANCELLED' | 'PENDING';
  valId: string;
  bankTransactionId: string;
  failureReason: string | null;
}

/**
 * Deterministic Non-Production Sandbox Payment Gateway Adapter.
 * Strictly disabled in production (`NODE_ENV=production`).
 * Provides realistic async redirect -> webhook -> verification -> refund workflows
 * for local development and automated test suites without processing live money.
 */
@Injectable()
export class SandboxTestPaymentProvider implements PaymentGatewayAdapter {
  readonly providerCode: PaymentProviderCode = 'sandbox_test';
  readonly displayName = 'Sandbox Test Gateway (Non-Production Simulation)';
  readonly isSandbox = true;

  private readonly sessions = new Map<string, SandboxTransactionState>();

  constructor(private readonly configService: ConfigService) {}

  private getConfig(): PaymentConfiguration {
    return this.configService.getOrThrow<PaymentConfiguration>('payment');
  }

  isConfigured(): boolean {
    return this.getConfig().sandboxTest.enabled;
  }

  supportsAutomaticRefund(): boolean {
    return this.isConfigured();
  }

  getSupportedMethods(): AvailablePaymentMethodDto[] {
    if (!this.isConfigured()) {
      return [];
    }

    return [
      {
        provider: 'sandbox_test',
        method: 'BKASH',
        label: 'bKash (Sandbox Test)',
        description: 'Simulated mobile wallet flow for non-production verification.',
        isSandbox: true,
      },
      {
        provider: 'sandbox_test',
        method: 'NAGAD',
        label: 'Nagad (Sandbox Test)',
        description: 'Simulated Nagad wallet flow for non-production verification.',
        isSandbox: true,
      },
      {
        provider: 'sandbox_test',
        method: 'CARD',
        label: 'Card Payment (Sandbox Test)',
        description: 'Simulated Visa/Mastercard authorization without charging real cards.',
        isSandbox: true,
      },
    ];
  }

  setTestSessionOutcome(
    providerReference: string,
    patch: Partial<
      Pick<SandboxTransactionState, 'status' | 'amount' | 'currency' | 'failureReason'>
    >,
  ): void {
    const existing = this.sessions.get(providerReference);
    if (!existing) {
      this.sessions.set(providerReference, {
        providerReference,
        amount: patch.amount ?? '0.00',
        currency: patch.currency ?? 'USD',
        status: patch.status ?? 'PENDING',
        valId: `sbx-val-${providerReference}`,
        bankTransactionId: `sbx-bank-${providerReference}`,
        failureReason: patch.failureReason ?? null,
      });
      return;
    }

    this.sessions.set(providerReference, {
      ...existing,
      ...patch,
    });
  }

  signWebhookPayload(payload: Record<string, unknown>): string {
    const secret = this.getConfig().sandboxTest.webhookSecret;
    const canonical = JSON.stringify(payload, Object.keys(payload).sort());
    return createHmac('sha256', secret).update(canonical, 'utf8').digest('hex');
  }

  async initiatePayment(
    input: ProviderInitiatePaymentInput,
  ): Promise<ProviderInitiatePaymentResult> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: 'Sandbox test gateway is disabled.',
      });
    }

    const cfg = this.getConfig();
    const providerReference = input.transactionReference;
    const valId = `sbx-val-${input.paymentId.slice(0, 8)}`;
    const bankTransactionId = `sbx-bank-${input.paymentId.slice(0, 8)}`;

    this.sessions.set(providerReference, {
      providerReference,
      amount: input.amount,
      currency: input.currency,
      status: 'PROCESSING',
      valId,
      bankTransactionId,
      failureReason: null,
    });

    const query = new URLSearchParams({
      bookingId: input.bookingId,
      bookingReference: input.bookingReference,
      paymentId: input.paymentId,
      providerReference,
      amount: input.amount,
      currency: input.currency,
      method: input.paymentMethod,
      returnUrl: `${cfg.frontendAppUrl}/payment/return`,
    });

    return {
      provider: 'sandbox_test',
      providerReference,
      gatewaySessionKey: `sbx-sess-${providerReference}`,
      redirectUrl: `${cfg.frontendAppUrl}/payment/sandbox-gateway?${query.toString()}`,
      rawMetadata: {
        sandbox: true,
        valId,
      },
    };
  }

  async verifyPayment(input: ProviderVerifyPaymentInput): Promise<ProviderVerifyPaymentResult> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: 'Sandbox test gateway is disabled.',
      });
    }

    const recorded = this.sessions.get(input.providerReference);
    let resolvedStatus = recorded?.status ?? 'PROCESSING';
    let failureReason = recorded?.failureReason ?? null;

    if (input.simulatedOutcome === 'SUCCESS') {
      resolvedStatus = 'PAID';
      failureReason = null;
    } else if (input.simulatedOutcome === 'FAILED') {
      resolvedStatus = 'FAILED';
      failureReason = failureReason ?? 'Simulated gateway decline in sandbox test mode.';
    } else if (input.simulatedOutcome === 'CANCELLED') {
      resolvedStatus = 'CANCELLED';
      failureReason = failureReason ?? 'Customer cancelled payment on sandbox gateway.';
    } else if (input.simulatedOutcome === 'PENDING') {
      resolvedStatus = 'PENDING';
      failureReason = null;
    }

    const amount = recorded?.amount ?? input.expectedAmount;
    const currency = recorded?.currency ?? input.expectedCurrency;
    const valId = recorded?.valId ?? input.valId ?? `sbx-val-${input.providerReference}`;
    const bankTransactionId = recorded?.bankTransactionId ?? `sbx-bank-${input.providerReference}`;

    if (recorded) {
      this.sessions.set(input.providerReference, {
        ...recorded,
        status: resolvedStatus,
        failureReason,
      });
    }

    return {
      status: resolvedStatus,
      verifiedAmount: amount,
      verifiedCurrency: currency,
      providerReference: input.providerReference,
      valId,
      bankTransactionId,
      failureReason,
      rawMetadata: {
        sandbox: true,
        verifiedVia: 'sandbox_test',
      },
    };
  }

  verifyWebhookSignature(
    payload: Record<string, unknown>,
    headers: Record<string, string | string[] | undefined>,
  ): ProviderWebhookCheckResult {
    if (!this.isConfigured()) {
      return { valid: false, reason: 'Sandbox test gateway is disabled.' };
    }

    const rawHeader = headers['x-scenovix-signature'];
    const signature = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;
    if (!signature) {
      return { valid: false, reason: 'Missing X-Scenovix-Signature webhook header.' };
    }

    const expected = this.signWebhookPayload(payload);
    const sigBuf = Buffer.from(signature.trim().toLowerCase(), 'utf8');
    const expBuf = Buffer.from(expected.trim().toLowerCase(), 'utf8');
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return { valid: false, reason: 'Invalid webhook HMAC signature.' };
    }

    return { valid: true };
  }

  parseWebhookEvent(payload: Record<string, unknown>): ProviderParsedWebhookEvent {
    const providerReference = String(payload.providerReference ?? payload.tran_id ?? '');
    const eventId = String(payload.eventId ?? '');
    const rawStatus = String(payload.status ?? 'PENDING').toUpperCase();
    const valId =
      typeof payload.valId === 'string' ? payload.valId : `sbx-val-${providerReference}`;

    let statusHint: ProviderParsedWebhookEvent['statusHint'] = 'PENDING';
    if (rawStatus === 'SUCCESS' || rawStatus === 'PAID' || rawStatus === 'VALID') {
      statusHint = 'SUCCESS';
    } else if (rawStatus === 'FAILED') {
      statusHint = 'FAILED';
    } else if (rawStatus === 'CANCELLED') {
      statusHint = 'CANCELLED';
    }

    const reportedAmount =
      payload.amount !== undefined && payload.amount !== null ? String(payload.amount) : null;
    const reportedCurrency = typeof payload.currency === 'string' ? payload.currency : null;

    if (providerReference) {
      this.setTestSessionOutcome(providerReference, {
        status:
          statusHint === 'SUCCESS'
            ? 'PAID'
            : statusHint === 'FAILED'
              ? 'FAILED'
              : statusHint === 'CANCELLED'
                ? 'CANCELLED'
                : 'PENDING',
        amount: reportedAmount ?? undefined,
        currency: reportedCurrency ?? undefined,
      });
    }

    return {
      eventKey: eventId || `sbx:${providerReference}:${rawStatus}`,
      eventType: `SANDBOX_${rawStatus}`,
      providerReference,
      valId,
      bankTransactionId:
        typeof payload.bankTransactionId === 'string'
          ? payload.bankTransactionId
          : `sbx-bank-${providerReference}`,
      statusHint,
      reportedAmount,
      reportedCurrency,
      redactedPayload: {
        eventId: eventId || null,
        providerReference,
        status: rawStatus,
        amount: reportedAmount,
        currency: reportedCurrency,
      },
    };
  }

  async initiateRefund(input: ProviderRefundInput): Promise<ProviderRefundResult> {
    if (!this.isConfigured()) {
      return {
        status: 'FAILED',
        providerRefundReference: null,
        failureReason: 'Sandbox test gateway is disabled.',
        rawMetadata: {},
      };
    }

    if (input.reason.toLowerCase().includes('simulate_refund_fail')) {
      return {
        status: 'FAILED',
        providerRefundReference: `sbx-rfnd-fail-${input.refundId.slice(0, 8)}`,
        failureReason: 'Simulated refund rejection by gateway.',
        rawMetadata: { sandbox: true },
      };
    }

    if (input.reason.toLowerCase().includes('simulate_refund_pending')) {
      return {
        status: 'PROCESSING',
        providerRefundReference: `sbx-rfnd-pend-${input.refundId.slice(0, 8)}`,
        failureReason: null,
        rawMetadata: { sandbox: true },
      };
    }

    return {
      status: 'SUCCEEDED',
      providerRefundReference: `sbx-rfnd-${input.refundId.slice(0, 8)}`,
      failureReason: null,
      rawMetadata: { sandbox: true },
    };
  }
}
