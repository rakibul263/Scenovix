import { z } from 'zod';

export const ANALYTICS_DATE_PRESETS = ['today', '7d', '30d', 'this_month', 'custom'] as const;
export const ANALYTICS_GRANULARITIES = ['day', 'week', 'month'] as const;
export const ANALYTICS_EXPORT_FORMATS = ['csv', 'xlsx', 'pdf'] as const;
export const ANALYTICS_REPORT_DATASETS = [
  'overview',
  'revenue',
  'branches',
  'movies',
  'showtimes',
  'bookings',
  'payments',
  'refunds',
  'cashiers',
  'checkins',
] as const;

export const analyticsFilterQuerySchema = z.object({
  preset: z.enum(ANALYTICS_DATE_PRESETS).optional(),
  fromDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'fromDate must be YYYY-MM-DD')
    .optional(),
  toDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'toDate must be YYYY-MM-DD')
    .optional(),
  branchId: z.string().uuid().optional(),
  movieId: z.string().uuid().optional(),
  cinemaId: z.string().uuid().optional(),
  channel: z.enum(['ALL', 'ONLINE', 'POS']).optional().default('ALL'),
  currency: z.string().trim().min(3).max(3).optional(),
  timezone: z.string().trim().min(1).max(64).optional(),
  granularity: z.enum(ANALYTICS_GRANULARITIES).optional().default('day'),
});

export const analyticsExportQuerySchema = analyticsFilterQuerySchema.extend({
  format: z.enum(ANALYTICS_EXPORT_FORMATS).default('csv'),
  dataset: z.enum(ANALYTICS_REPORT_DATASETS).default('overview'),
});
