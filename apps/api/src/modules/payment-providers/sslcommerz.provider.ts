import { createHash, timingSafeEqual } from 'node:crypto';

import {
  BadGatewayException,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type AvailablePaymentMethodDto,
  BookingErrorCode,
  type PaymentMethodValue,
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

function md5Hex(value: string): string {
  return createHash('md5').update(value, 'utf8').digest('hex');
}

function timingSafeHexEquals(a: string, b: string): boolean {
  const normA = a.trim().toLowerCase();
  const normB = b.trim().toLowerCase();
  if (!normA || normA.length !== normB.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(normA, 'utf8'), Buffer.from(normB, 'utf8'));
}

function redactGatewayPayload(payload: Record<string, unknown>): Record<string, unknown> {
  const blocked = new Set(['store_passwd', 'store_password', 'card_no', 'cvv', 'verify_sign']);
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload)) {
    out[k] = blocked.has(k.toLowerCase()) ? '[REDACTED]' : v;
  }
  return out;
}

/**
 * Official SSLCOMMERZ v4 Bangladesh Payment Gateway Adapter.
 * Implements official documentation (`https://developer.sslcommerz.com`):
 * - Session Initiation: POST /gwprocess/v4/api.php
 * - IPN / Callback Hash Verification: verify_sign + verify_key + md5(store_passwd)
 * - Order Validation API: GET /validator/api/validationserverAPI.php
 * - Refund API: GET /validator/api/merchantTransIDvalidationAPI.php
 */
@Injectable()
export class SslcommerzPaymentProvider implements PaymentGatewayAdapter {
  private readonly logger = new Logger(SslcommerzPaymentProvider.name);
  readonly providerCode: PaymentProviderCode = 'sslcommerz';
  readonly displayName = 'SSLCOMMERZ (Bangladesh Cards, bKash, Nagad & Net Banking)';

  constructor(private readonly configService: ConfigService) {}

  private getConfig(): PaymentConfiguration['sslcommerz'] {
    return this.configService.getOrThrow<PaymentConfiguration>('payment').sslcommerz;
  }

  get isSandbox(): boolean {
    return this.getConfig().sandbox;
  }

  private getBaseUrl(): string {
    return this.getConfig().sandbox
      ? 'https://sandbox.sslcommerz.com'
      : 'https://securepay.sslcommerz.com';
  }

  isConfigured(): boolean {
    return this.getConfig().configured;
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
        provider: 'sslcommerz',
        method: 'SSLCOMMERZ',
        label: 'SSLCOMMERZ Checkout (All Bangladesh Methods)',
        description:
          'Pay securely with Visa, Mastercard, bKash, Nagad, Rocket, Upay, or Internet Banking.',
        isSandbox: this.isSandbox,
      },
      {
        provider: 'sslcommerz',
        method: 'BKASH',
        label: 'bKash via SSLCOMMERZ',
        description: 'Redirect directly to SSLCOMMERZ bKash wallet authorization.',
        isSandbox: this.isSandbox,
      },
      {
        provider: 'sslcommerz',
        method: 'NAGAD',
        label: 'Nagad via SSLCOMMERZ',
        description: 'Redirect directly to SSLCOMMERZ Nagad wallet authorization.',
        isSandbox: this.isSandbox,
      },
      {
        provider: 'sslcommerz',
        method: 'CARD',
        label: 'Debit / Credit Card via SSLCOMMERZ',
        description: 'Visa, Mastercard, or local bank cards processed via SSLCOMMERZ.',
        isSandbox: this.isSandbox,
      },
    ];
  }

  private resolveMultiCardFilter(method: PaymentMethodValue): string | undefined {
    if (method === 'BKASH') return 'bkash';
    if (method === 'NAGAD') return 'nagad';
    if (method === 'CARD') return 'visa,master,amex';
    return undefined;
  }

  async initiatePayment(
    input: ProviderInitiatePaymentInput,
  ): Promise<ProviderInitiatePaymentResult> {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      throw new ServiceUnavailableException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: 'SSLCOMMERZ credentials are not configured on the server.',
      });
    }

    const params = new URLSearchParams({
      store_id: cfg.storeId,
      store_passwd: cfg.storePassword,
      total_amount: input.amount,
      currency: input.currency,
      tran_id: input.transactionReference,
      success_url: input.successUrl,
      fail_url: input.failUrl,
      cancel_url: input.cancelUrl,
      ipn_url: input.ipnUrl,
      shipping_method: 'NO',
      num_of_item: '1',
      product_name: `Cinema Tickets: ${input.movieTitle}`.slice(0, 200),
      product_category: 'Entertainment',
      product_profile: 'non-physical-goods',
      cus_name: input.customerName.slice(0, 50),
      cus_email: input.customerEmail.slice(0, 50),
      cus_add1: input.branchName.slice(0, 50),
      cus_city: 'Dhaka',
      cus_postcode: '1000',
      cus_country: 'Bangladesh',
      cus_phone: input.customerPhone.slice(0, 20),
      value_a: input.bookingId,
      value_b: input.paymentId,
    });

    const multiCardName = this.resolveMultiCardFilter(input.paymentMethod);
    if (multiCardName) {
      params.set('multi_card_name', multiCardName);
    }

    let responseJson: Record<string, unknown>;
    try {
      const response = await fetch(`${this.getBaseUrl()}/gwprocess/v4/api.php`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
        signal: AbortSignal.timeout(15_000),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      responseJson = (await response.json()) as Record<string, unknown>;
    } catch (error) {
      this.logger.warn(
        `SSLCOMMERZ session initiation failed for ref ${input.transactionReference}: ${
          error instanceof Error ? error.message : 'unknown'
        }`,
      );
      throw new BadGatewayException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: 'Unable to reach SSLCOMMERZ payment gateway right now. Please try again.',
      });
    }

    const status = String(responseJson.status ?? '').toUpperCase();
    const gatewayUrl = String(responseJson.GatewayPageURL ?? '');
    const sessionKey = typeof responseJson.sessionkey === 'string' ? responseJson.sessionkey : null;

    if (status !== 'SUCCESS' || !gatewayUrl) {
      throw new BadGatewayException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message:
          typeof responseJson.failedreason === 'string' && responseJson.failedreason
            ? responseJson.failedreason
            : 'SSLCOMMERZ declined to initialize a payment session.',
      });
    }

    return {
      provider: 'sslcommerz',
      providerReference: input.transactionReference,
      gatewaySessionKey: sessionKey,
      redirectUrl: gatewayUrl,
      rawMetadata: {
        status: responseJson.status,
        sessionkey: sessionKey,
        sandbox: cfg.sandbox,
      },
    };
  }

  async verifyPayment(input: ProviderVerifyPaymentInput): Promise<ProviderVerifyPaymentResult> {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      throw new ServiceUnavailableException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: 'SSLCOMMERZ credentials are not configured.',
      });
    }

    if (!input.valId) {
      return {
        status: 'PENDING',
        verifiedAmount: null,
        verifiedCurrency: null,
        providerReference: input.providerReference,
        valId: null,
        bankTransactionId: null,
        failureReason: 'Missing SSLCOMMERZ val_id for server-side validation.',
        rawMetadata: {},
      };
    }

    const query = new URLSearchParams({
      val_id: input.valId,
      store_id: cfg.storeId,
      store_passwd: cfg.storePassword,
      format: 'json',
    });

    let data: Record<string, unknown>;
    try {
      const response = await fetch(
        `${this.getBaseUrl()}/validator/api/validationserverAPI.php?${query.toString()}`,
        {
          method: 'GET',
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      data = (await response.json()) as Record<string, unknown>;
    } catch (error) {
      throw new BadGatewayException({
        error: BookingErrorCode.PaymentVerificationFailed,
        message: `SSLCOMMERZ verification request failed: ${
          error instanceof Error ? error.message : 'network error'
        }`,
      });
    }

    const rawStatus = String(data.status ?? '').toUpperCase();
    const tranId = String(data.tran_id ?? input.providerReference);
    const valId = typeof data.val_id === 'string' ? data.val_id : input.valId;
    const bankTranId = typeof data.bank_tran_id === 'string' ? data.bank_tran_id : null;
    const reportedAmount =
      data.amount !== undefined && data.amount !== null ? String(data.amount) : null;
    const reportedCurrency =
      typeof data.currency_type === 'string'
        ? data.currency_type
        : typeof data.currency === 'string'
          ? data.currency
          : null;

    if (rawStatus === 'VALID' || rawStatus === 'VALIDATED') {
      return {
        status: 'PAID',
        verifiedAmount: reportedAmount,
        verifiedCurrency: reportedCurrency,
        providerReference: tranId,
        valId,
        bankTransactionId: bankTranId,
        failureReason: null,
        rawMetadata: redactGatewayPayload(data),
      };
    }

    if (rawStatus === 'CANCELLED') {
      return {
        status: 'CANCELLED',
        verifiedAmount: reportedAmount,
        verifiedCurrency: reportedCurrency,
        providerReference: tranId,
        valId,
        bankTransactionId: bankTranId,
        failureReason: 'Customer cancelled SSLCOMMERZ transaction.',
        rawMetadata: redactGatewayPayload(data),
      };
    }

    if (rawStatus === 'FAILED' || rawStatus === 'INVALID_TRANSACTION') {
      return {
        status: 'FAILED',
        verifiedAmount: reportedAmount,
        verifiedCurrency: reportedCurrency,
        providerReference: tranId,
        valId,
        bankTransactionId: bankTranId,
        failureReason:
          typeof data.error === 'string' ? data.error : `Gateway returned ${rawStatus}.`,
        rawMetadata: redactGatewayPayload(data),
      };
    }

    return {
      status: 'PROCESSING',
      verifiedAmount: reportedAmount,
      verifiedCurrency: reportedCurrency,
      providerReference: tranId,
      valId,
      bankTransactionId: bankTranId,
      failureReason: null,
      rawMetadata: redactGatewayPayload(data),
    };
  }

  /**
   * Implements SSLCOMMERZ official IPN / callback signature check:
   * 1. Split `verify_key` comma list and sort keys ascending.
   * 2. Append `store_passwd = md5(store_password)`.
   * 3. Concatenate `key=value&...` and verify `md5(string) === verify_sign`.
   */
  verifyWebhookSignature(payload: Record<string, unknown>): ProviderWebhookCheckResult {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      return { valid: false, reason: 'SSLCOMMERZ credentials are not configured.' };
    }

    const verifySign = typeof payload.verify_sign === 'string' ? payload.verify_sign.trim() : '';
    const verifyKey = typeof payload.verify_key === 'string' ? payload.verify_key.trim() : '';

    if (!verifySign || !verifyKey) {
      return { valid: false, reason: 'Missing SSLCOMMERZ verify_sign or verify_key.' };
    }

    const keys = verifyKey
      .split(',')
      .map((k) => k.trim())
      .filter((k) => k.length > 0);
    keys.push('store_passwd');
    keys.sort();

    const hashedStorePasswd = md5Hex(cfg.storePassword);
    const hashParts = keys.map((key) => {
      if (key === 'store_passwd') {
        return `store_passwd=${hashedStorePasswd}`;
      }
      const val = payload[key] ?? '';
      return `${key}=${String(val)}`;
    });

    const computed = md5Hex(hashParts.join('&'));
    if (!timingSafeHexEquals(computed, verifySign)) {
      return { valid: false, reason: 'SSLCOMMERZ verify_sign signature mismatch.' };
    }

    return { valid: true };
  }

  parseWebhookEvent(payload: Record<string, unknown>): ProviderParsedWebhookEvent {
    const tranId = String(payload.tran_id ?? '');
    const valId = typeof payload.val_id === 'string' ? payload.val_id : null;
    const bankTranId = typeof payload.bank_tran_id === 'string' ? payload.bank_tran_id : null;
    const rawStatus = String(payload.status ?? '').toUpperCase();

    let statusHint: ProviderParsedWebhookEvent['statusHint'] = 'PENDING';
    if (rawStatus === 'VALID' || rawStatus === 'VALIDATED') {
      statusHint = 'SUCCESS';
    } else if (rawStatus === 'CANCELLED') {
      statusHint = 'CANCELLED';
    } else if (rawStatus === 'FAILED') {
      statusHint = 'FAILED';
    }

    const eventKey = valId
      ? `ssl:${tranId}:${valId}:${rawStatus}`
      : `ssl:${tranId}:${rawStatus}:${String(payload.tran_date ?? '')}`;

    return {
      eventKey,
      eventType: `SSLCOMMERZ_${rawStatus || 'UNKNOWN'}`,
      providerReference: tranId,
      valId,
      bankTransactionId: bankTranId,
      statusHint,
      reportedAmount:
        payload.amount !== undefined && payload.amount !== null ? String(payload.amount) : null,
      reportedCurrency:
        typeof payload.currency === 'string'
          ? payload.currency
          : typeof payload.currency_type === 'string'
            ? payload.currency_type
            : null,
      redactedPayload: redactGatewayPayload(payload),
    };
  }

  async initiateRefund(input: ProviderRefundInput): Promise<ProviderRefundResult> {
    const cfg = this.getConfig();
    if (!cfg.configured) {
      return {
        status: 'FAILED',
        providerRefundReference: null,
        failureReason: 'SSLCOMMERZ credentials are not configured.',
        rawMetadata: {},
      };
    }

    if (!input.bankTransactionId) {
      return {
        status: 'FAILED',
        providerRefundReference: null,
        failureReason: 'Missing SSLCOMMERZ bank_tran_id required for API refund.',
        rawMetadata: {},
      };
    }

    const query = new URLSearchParams({
      bank_tran_id: input.bankTransactionId,
      refund_amount: input.refundAmount,
      refund_remarks: input.reason.slice(0, 200),
      refund_trans_id: input.refundId,
      refe_id: input.refundId,
      store_id: cfg.storeId,
      store_passwd: cfg.storePassword,
      format: 'json',
    });

    try {
      const response = await fetch(
        `${this.getBaseUrl()}/validator/api/merchantTransIDvalidationAPI.php?${query.toString()}`,
        {
          method: 'GET',
          signal: AbortSignal.timeout(15_000),
        },
      );
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data = (await response.json()) as Record<string, unknown>;
      const status = String(data.status ?? '').toLowerCase();
      const refundRef =
        typeof data.refund_ref_id === 'string' ? data.refund_ref_id : input.refundId;

      if (status === 'success' || status === 'refunded') {
        return {
          status: 'SUCCEEDED',
          providerRefundReference: refundRef,
          failureReason: null,
          rawMetadata: redactGatewayPayload(data),
        };
      }
      if (status === 'processing' || status === 'initiated') {
        return {
          status: 'PROCESSING',
          providerRefundReference: refundRef,
          failureReason: null,
          rawMetadata: redactGatewayPayload(data),
        };
      }

      return {
        status: 'FAILED',
        providerRefundReference: refundRef,
        failureReason:
          typeof data.errorReason === 'string'
            ? data.errorReason
            : 'SSLCOMMERZ declined the refund request.',
        rawMetadata: redactGatewayPayload(data),
      };
    } catch (error) {
      return {
        status: 'FAILED',
        providerRefundReference: null,
        failureReason:
          error instanceof Error
            ? error.message
            : 'Failed to communicate with SSLCOMMERZ refund API.',
        rawMetadata: {},
      };
    }
  }
}
