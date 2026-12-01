import { z } from 'zod';

export const wsSubscribeBranchSchema = z.object({
  branchId: z.string().uuid(),
});

export const wsSubscribeBookingSchema = z.object({
  bookingId: z.string().uuid(),
});

export const wsSubscribeUserSchema = z.object({
  userId: z.string().uuid(),
});

export const wsSubscribeAdminSchema = z.object({
  scope: z.enum(['global']).default('global'),
});

export const wsHeartbeatSchema = z.object({
  surface: z.enum(['customer', 'pos', 'scanner', 'admin']).optional(),
  branchId: z.string().uuid().optional(),
  clientTime: z.string().max(64).optional(),
});

export const wsGenericSubscribeRoomSchema = z.object({
  room: z
    .string()
    .trim()
    .regex(
      /^(user:[0-9a-f-]{36}|notification:[0-9a-f-]{36}|booking:[0-9a-f-]{36}|branch:[0-9a-f-]{36}|showtime:[0-9a-f-]{36}|admin:global)$/i,
      'Invalid room format.',
    ),
});
