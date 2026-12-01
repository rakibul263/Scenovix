import { z } from 'zod';

export const verifyTicketQrSchema = z.object({
  qrTokenOrUrl: z.string().trim().min(8, 'QR token or verification URL is required.').max(1024),
  branchId: z.string().uuid().optional(),
  terminalId: z.string().uuid().optional(),
  deviceReference: z.string().trim().max(128).optional(),
  checkIn: z.boolean().default(true),
});

export const verifyTicketManualSchema = z.object({
  ticketId: z.string().uuid().optional(),
  ticketNumber: z.string().trim().min(4).max(40).optional(),
  branchId: z.string().uuid().optional(),
  terminalId: z.string().uuid().optional(),
  deviceReference: z.string().trim().max(128).optional(),
  checkIn: z.boolean().default(true),
});

export const lookupPosTicketsSchema = z.object({
  query: z.string().trim().min(2, 'Enter at least 2 characters to search tickets.').max(64),
  branchId: z.string().uuid().optional(),
});

export const voidTicketSchema = z.object({
  reason: z.string().trim().min(3, 'Void reason is required.').max(500),
});

export const updateBranchEntryPolicySchema = z.object({
  entryOpenMinutesBefore: z.coerce.number().int().min(0).max(360),
  entryCloseMinutesAfterStart: z.coerce.number().int().min(0).max(360).nullable().optional(),
  entryInstructions: z.string().trim().max(500).nullable().optional(),
});

export type VerifyTicketQrInput = z.infer<typeof verifyTicketQrSchema>;
export type VerifyTicketManualInput = z.infer<typeof verifyTicketManualSchema>;
export type LookupPosTicketsInput = z.infer<typeof lookupPosTicketsSchema>;
export type VoidTicketInput = z.infer<typeof voidTicketSchema>;
export type UpdateBranchEntryPolicyInput = z.infer<typeof updateBranchEntryPolicySchema>;
