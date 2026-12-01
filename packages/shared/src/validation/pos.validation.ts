import { z } from 'zod';

const decimalMoneyRegex = /^\d+(?:\.\d{1,2})?$/;

export const createPosTerminalSchema = z.object({
  terminalCode: z
    .string()
    .trim()
    .min(2, 'Terminal code must be at least 2 characters.')
    .max(32)
    .regex(
      /^[A-Za-z0-9_-]+$/,
      'Terminal code may only contain letters, numbers, hyphens, and underscores.',
    ),
  name: z.string().trim().min(2, 'Terminal name is required.').max(100),
  allowConcurrentShifts: z.boolean().optional(),
  paperWidth: z.enum(['80mm', '58mm', 'A4']).optional(),
  footerNote: z.string().trim().max(200).optional(),
});

export const updatePosTerminalSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  isActive: z.boolean().optional(),
  allowConcurrentShifts: z.boolean().optional(),
  paperWidth: z.enum(['80mm', '58mm', 'A4']).optional(),
  footerNote: z.string().trim().max(200).optional(),
});

export const openCashierShiftSchema = z.object({
  terminalId: z.string().uuid('Valid terminal identifier is required.'),
  openingCashBalance: z
    .string()
    .trim()
    .regex(decimalMoneyRegex, 'Opening cash balance must be a valid non-negative decimal.'),
  openingNotes: z.string().trim().max(500).optional(),
});

export const createCashAdjustmentSchema = z.object({
  adjustmentType: z.enum(['PAID_IN', 'PAID_OUT', 'SAFE_DROP']),
  amount: z
    .string()
    .trim()
    .regex(decimalMoneyRegex, 'Adjustment amount must be a positive decimal.'),
  reason: z.string().trim().min(3, 'Reason is required for cash adjustments.').max(300),
});

export const closeCashierShiftSchema = z.object({
  closingCashBalance: z
    .string()
    .trim()
    .regex(decimalMoneyRegex, 'Actual drawer cash count must be a non-negative decimal.'),
  closingNotes: z.string().trim().max(500).optional(),
  reconciliationNotes: z.string().trim().max(500).optional(),
});

export const approveCashierShiftSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  notes: z.string().trim().max(500).optional(),
});

export const quotePosSaleSchema = z.object({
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

export const createPosSaleSchema = z.object({
  holdGroupId: z.string().uuid('Valid seat hold identifier is required.'),
  showtimeId: z.string().uuid('Valid showtime identifier is required.'),
  terminalId: z.string().uuid('Valid terminal identifier is required.'),
  paymentMethod: z.enum(['CASH', 'CARD', 'BKASH', 'NAGAD', 'STRIPE', 'SSLCOMMERZ', 'OTHER']),
  amountTendered: z
    .string()
    .trim()
    .regex(decimalMoneyRegex, 'Amount tendered must be a valid non-negative decimal.')
    .optional(),
  promoCode: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
  customerName: z.string().trim().max(200).optional(),
  customerPhone: z.string().trim().max(32).optional(),
  customerEmail: z.string().trim().email('Valid email address required.').max(255).optional(),
  posNotes: z.string().trim().max(500).optional(),
  customerOrigin: z.string().url().optional(),
});

export const recordReceiptPrintSchema = z.object({
  paperWidth: z.enum(['80mm', '58mm', 'A4']).optional(),
  reason: z.string().trim().max(300).optional(),
  isReprint: z.boolean().optional(),
});

export const listPosSalesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  search: z.string().trim().max(120).optional(),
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
  paymentMethod: z
    .enum(['CASH', 'CARD', 'BKASH', 'NAGAD', 'STRIPE', 'SSLCOMMERZ', 'OTHER'])
    .optional(),
  channel: z.enum(['ONLINE', 'POS']).optional(),
  fromDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  toDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export const posReportsQuerySchema = z.object({
  fromDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  toDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

export type CreatePosTerminalInput = z.infer<typeof createPosTerminalSchema>;
export type UpdatePosTerminalInput = z.infer<typeof updatePosTerminalSchema>;
export type OpenCashierShiftInput = z.infer<typeof openCashierShiftSchema>;
export type CreateCashAdjustmentInput = z.infer<typeof createCashAdjustmentSchema>;
export type CloseCashierShiftInput = z.infer<typeof closeCashierShiftSchema>;
export type ApproveCashierShiftInput = z.infer<typeof approveCashierShiftSchema>;
export type QuotePosSaleInput = z.infer<typeof quotePosSaleSchema>;
export type CreatePosSaleInput = z.infer<typeof createPosSaleSchema>;
export type RecordReceiptPrintInput = z.infer<typeof recordReceiptPrintSchema>;
export type ListPosSalesQueryInput = z.infer<typeof listPosSalesQuerySchema>;
export type PosReportsQueryInput = z.infer<typeof posReportsQuerySchema>;
