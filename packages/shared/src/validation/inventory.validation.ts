import { z } from 'zod';

export const CANONICAL_SEAT_STATES = [
  'AVAILABLE',
  'HELD',
  'SOLD',
  'BLOCKED',
  'UNAVAILABLE',
] as const;

export const SEAT_HOLD_STATUS_VALUES = ['ACTIVE', 'RELEASED', 'EXPIRED', 'CONSUMED'] as const;
export const HOLD_CHANNEL_VALUES = ['ONLINE', 'POS'] as const;

export const createSeatHoldSchema = z.object({
  seatIds: z
    .array(z.string().uuid('Each seatId must be a valid UUID'))
    .min(1, 'Select at least one seat')
    .max(20, 'Seat selection exceeds limit'),
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
});

export const extendSeatHoldSchema = z.object({
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
});

export const adminSeatBlockSchema = z.object({
  seatIds: z
    .array(z.string().uuid('Each seatId must be a valid UUID'))
    .min(1, 'Select at least one seat')
    .max(200),
  reason: z.string().trim().min(3, 'Provide a documented reason').max(500),
  targetState: z.enum(['BLOCKED', 'UNAVAILABLE']).default('BLOCKED'),
  overrideActiveHold: z.boolean().default(false),
});

export const adminSeatUnblockSchema = z.object({
  seatIds: z
    .array(z.string().uuid('Each seatId must be a valid UUID'))
    .min(1, 'Select at least one seat')
    .max(200),
  reason: z.string().trim().min(2).max(500).optional(),
});

export const wsShowtimeRoomSchema = z.object({
  showtimeId: z.string().uuid('Invalid showtimeId'),
});

export type CreateSeatHoldInput = z.infer<typeof createSeatHoldSchema>;
export type ExtendSeatHoldInput = z.infer<typeof extendSeatHoldSchema>;
export type AdminSeatBlockInput = z.infer<typeof adminSeatBlockSchema>;
export type AdminSeatUnblockInput = z.infer<typeof adminSeatUnblockSchema>;
