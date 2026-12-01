import { z } from 'zod';

export const NOTIFICATION_CATEGORY_VALUES = [
  'BOOKING',
  'PAYMENT',
  'TICKET',
  'SHOWTIME',
  'MOVIE',
  'BRANCH_OPERATIONS',
  'EMPLOYEE_ADMIN',
  'SYSTEM_ALERT',
] as const;

export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  unreadOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .optional()
    .transform((val) => val === true || val === 'true'),
  category: z.enum(NOTIFICATION_CATEGORY_VALUES).optional(),
});
