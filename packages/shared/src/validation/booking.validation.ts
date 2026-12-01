import { z } from 'zod';

export const createBookingFromHoldSchema = z.object({
  holdGroupId: z.string().uuid('Valid seat hold identifier is required.'),
  showtimeId: z.string().uuid('Valid showtime identifier is required.'),
  promoCode: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/, 'Promo code must use letters, numbers, hyphens, or underscores.')
    .optional(),
});

export const quoteBookingPriceSchema = createBookingFromHoldSchema;

export const initiatePaymentSchema = z.object({
  paymentMethod: z.enum(['CASH', 'CARD', 'BKASH', 'NAGAD', 'STRIPE', 'SSLCOMMERZ', 'OTHER']),
  customerOrigin: z.string().url().optional(),
});

export const verifyPaymentReturnSchema = z.object({
  bookingId: z.string().uuid(),
  paymentId: z.string().uuid().optional(),
  provider: z.string().trim().min(1).max(64).optional(),
  providerReference: z.string().trim().min(1).max(255).optional(),
  valId: z.string().trim().min(1).max(255).optional(),
  simulatedOutcome: z.enum(['SUCCESS', 'FAILED', 'CANCELLED', 'PENDING']).optional(),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().min(3).max(500).optional(),
});

export const requestRefundSchema = z.object({
  reason: z.string().trim().min(3, 'Refund reason is required.').max(500),
  amount: z
    .string()
    .trim()
    .regex(/^\d+(?:\.\d{1,2})?$/, 'Refund amount must be a valid positive decimal.')
    .optional(),
});

export const listBookingsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  status: z
    .enum([
      'PENDING',
      'CONFIRMED',
      'CANCELLED',
      'EXPIRED',
      'REFUND_PENDING',
      'PARTIALLY_REFUNDED',
      'REFUNDED',
      'FAILED',
    ])
    .optional(),
});

export type CreateBookingFromHoldInput = z.infer<typeof createBookingFromHoldSchema>;
export type QuoteBookingPriceInput = z.infer<typeof quoteBookingPriceSchema>;
export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;
export type VerifyPaymentReturnInput = z.infer<typeof verifyPaymentReturnSchema>;
export type CancelBookingInput = z.infer<typeof cancelBookingSchema>;
export type RequestRefundInput = z.infer<typeof requestRefundSchema>;
export type ListBookingsQueryInput = z.infer<typeof listBookingsQuerySchema>;
