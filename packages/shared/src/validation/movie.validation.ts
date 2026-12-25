import { z } from 'zod';

export const MOVIE_STATUS_VALUES = [
  'DRAFT',
  'PUBLISHED',
  'COMING_SOON',
  'NOW_SHOWING',
  'ENDED',
  'ARCHIVED',
] as const;

export const AGE_RATING_VALUES = ['G', 'PG', 'PG-13', 'R', 'NC-17', 'U', 'UA', 'CUSTOM'] as const;

export const MOVIE_MEDIA_TYPE_VALUES = [
  'POSTER',
  'BACKDROP',
  'BANNER',
  'TRAILER',
  'GALLERY',
  'STILL',
] as const;

export const MOVIE_MEDIA_STORAGE_PROVIDER_VALUES = [
  'LOCAL_MANAGED',
  'CLOUDINARY',
  'EXTERNAL_URL',
] as const;

export const CAST_CREDIT_TYPE_VALUES = ['CAST', 'CREW'] as const;

export const BRANCH_MOVIE_STATUS_VALUES = ['DRAFT', 'PUBLISHED', 'PAUSED', 'ENDED'] as const;

export const SHOWTIME_STATUS_VALUES = [
  'DRAFT',
  'SCHEDULED',
  'PUBLISHED',
  'ACTIVE',
  'COMPLETED',
  'CANCELLED',
] as const;

export const PRICING_DAY_TYPE_VALUES = ['ALL', 'WEEKDAY', 'WEEKEND', 'SPECIAL_DAY'] as const;

const optionalTrimmed = (max: number) => z.string().trim().max(max).optional().or(z.literal(''));
const optionalDateString = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD format')
  .optional()
  .or(z.literal(''));

export const createGenreSchema = z.object({
  name: z.string().trim().min(2, 'Genre name is required').max(80),
  slug: z
    .string()
    .trim()
    .min(2, 'Genre slug is required')
    .max(80)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Slug must contain lowercase letters, numbers, and hyphens',
    ),
  description: optionalTrimmed(1000),
});

export const updateGenreSchema = createGenreSchema.partial();

export const movieMediaItemSchema = z.object({
  mediaType: z.enum(MOVIE_MEDIA_TYPE_VALUES),
  url: z.string().trim().min(1, 'Media URL is required').max(2000),
  storageProvider: z.enum(MOVIE_MEDIA_STORAGE_PROVIDER_VALUES).default('EXTERNAL_URL'),
  storageKey: optionalTrimmed(255),
  altText: optionalTrimmed(255),
  displayOrder: z.coerce.number().int().min(0).max(999).default(0),
  isPrimary: z.boolean().default(false),
});

export const movieCastItemSchema = z.object({
  personName: z.string().trim().min(1, 'Person name is required').max(150),
  creditType: z.enum(CAST_CREDIT_TYPE_VALUES).default('CAST'),
  roleType: z.string().trim().min(1, 'Role is required').max(64).default('ACTOR'),
  characterName: optionalTrimmed(150),
  biography: optionalTrimmed(4000),
  profileImageUrl: optionalTrimmed(2000),
  billingOrder: z.coerce.number().int().min(0).max(999).default(0),
});

const baseMovieSchema = z.object({
  title: z.string().trim().min(1, 'Movie title is required').max(255),
  originalTitle: optionalTrimmed(255),
  slug: z
    .string()
    .trim()
    .min(2, 'Movie slug is required')
    .max(255)
    .regex(
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
      'Slug must contain lowercase letters, numbers, and hyphens',
    ),
  description: optionalTrimmed(1000),
  fullSynopsis: optionalTrimmed(10000),
  durationMinutes: z.coerce.number().int().min(1, 'Duration must be positive').max(600),
  releaseDate: optionalDateString,
  endDate: optionalDateString,
  language: z.string().trim().min(2, 'Primary language is required').max(64),
  audioLanguages: z.array(z.string().trim().min(1).max(64)).default([]),
  subtitleLanguages: z.array(z.string().trim().min(1).max(64)).default([]),
  productionCountry: optionalTrimmed(100),
  ageRating: optionalTrimmed(32),
  ageRatingSystem: optionalTrimmed(64),
  director: optionalTrimmed(150),
  status: z.enum(['DRAFT', 'PUBLISHED', 'COMING_SOON', 'NOW_SHOWING']).default('DRAFT'),
  genreIds: z.array(z.string().uuid('Invalid genre ID')).default([]),
  media: z.array(movieMediaItemSchema).default([]),
  castAndCrew: z.array(movieCastItemSchema).default([]),
});

const releaseWindowRefinement = (data: { releaseDate?: string; endDate?: string }) => {
  if (data.releaseDate && data.endDate) {
    return data.endDate >= data.releaseDate;
  }
  return true;
};

export const createMovieSchema = baseMovieSchema.refine(releaseWindowRefinement, {
  path: ['endDate'],
  message: 'End date cannot be earlier than release date.',
});

export const updateMovieSchema = baseMovieSchema.partial().refine(releaseWindowRefinement, {
  path: ['endDate'],
  message: 'End date cannot be earlier than release date.',
});

export const branchMovieAssignmentItemSchema = z
  .object({
    branchId: z.string().uuid('Invalid branch ID'),
    isAvailable: z.boolean().default(true),
    branchStatus: z.enum(BRANCH_MOVIE_STATUS_VALUES).default('PUBLISHED'),
    availableFrom: z.string().trim().optional().or(z.literal('')),
    availableUntil: z.string().trim().optional().or(z.literal('')),
  })
  .refine(
    (item) => {
      if (item.availableFrom && item.availableUntil) {
        return new Date(item.availableUntil) > new Date(item.availableFrom);
      }
      return true;
    },
    {
      path: ['availableUntil'],
      message: 'Available-until date must be after available-from date.',
    },
  );

export const updateMovieBranchesSchema = z.object({
  assignments: z.array(branchMovieAssignmentItemSchema),
});

export const showtimeCategoryPriceOverrideSchema = z.object({
  seatCategoryId: z.string().uuid('Invalid seat category ID'),
  basePrice: z
    .string()
    .trim()
    .regex(/^\d+(?:\.\d{1,2})?$/, 'Enter a valid decimal price'),
  categoryAdjustment: z
    .string()
    .trim()
    .regex(/^-?\d+(?:\.\d{1,2})?$/, 'Enter a valid adjustment')
    .default('0.00'),
  dayType: z.enum(PRICING_DAY_TYPE_VALUES).default('ALL'),
});

export const createShowtimeSchema = z
  .object({
    movieId: z.string().uuid('Select a movie'),
    branchId: z.string().uuid('Select a branch'),
    screenId: z.string().uuid('Select a screen'),
    startTime: z.string().trim().optional(),
    localDate: optionalDateString,
    localStartTime: z
      .string()
      .trim()
      .regex(/^\d{2}:\d{2}$/, 'Use HH:mm 24-hour format')
      .optional(),
    turnaroundMinutes: z.coerce.number().int().min(0).max(240).optional(),
    language: z.string().trim().min(2).max(64),
    subtitleLanguage: optionalTrimmed(64),
    basePrice: z
      .string()
      .trim()
      .regex(/^\d+(?:\.\d{1,2})?$/, 'Base price must be a non-negative decimal string')
      .optional()
      .or(z.literal('')),
    pricingPresetName: optionalTrimmed(120),
    categoryOverrides: z.array(showtimeCategoryPriceOverrideSchema).default([]),
    status: z.enum(['DRAFT', 'SCHEDULED', 'PUBLISHED']).default('PUBLISHED'),
    notes: optionalTrimmed(2000),
  })
  .refine(
    (data) => Boolean(data.startTime) || (Boolean(data.localDate) && Boolean(data.localStartTime)),
    {
      path: ['localStartTime'],
      message: 'Provide either a UTC startTime or both localDate and localStartTime.',
    },
  );

export const updateShowtimeSchema = z.object({
  screenId: z.string().uuid('Select a screen').optional(),
  startTime: z.string().trim().optional(),
  localDate: optionalDateString,
  localStartTime: z
    .string()
    .trim()
    .regex(/^\d{2}:\d{2}$/, 'Use HH:mm 24-hour format')
    .optional(),
  turnaroundMinutes: z.coerce.number().int().min(0).max(240).optional(),
  language: z.string().trim().min(2).max(64).optional(),
  subtitleLanguage: optionalTrimmed(64),
  basePrice: z
    .string()
    .trim()
    .regex(/^\d+(?:\.\d{1,2})?$/, 'Base price must be a non-negative decimal string')
    .optional()
    .or(z.literal('')),
  pricingPresetName: optionalTrimmed(120),
  categoryOverrides: z.array(showtimeCategoryPriceOverrideSchema).optional(),
  notes: optionalTrimmed(2000),
});

export type CreateGenreInput = z.infer<typeof createGenreSchema>;
export type UpdateGenreInput = z.infer<typeof updateGenreSchema>;
export type MovieMediaInput = z.infer<typeof movieMediaItemSchema>;
export type MovieCastInput = z.infer<typeof movieCastItemSchema>;
export type CreateMovieInput = z.infer<typeof createMovieSchema>;
export type UpdateMovieInput = z.infer<typeof updateMovieSchema>;
export type BranchMovieAssignmentInput = z.infer<typeof branchMovieAssignmentItemSchema>;
export type UpdateMovieBranchesInput = z.infer<typeof updateMovieBranchesSchema>;
export type CreateShowtimeInput = z.infer<typeof createShowtimeSchema>;
export type UpdateShowtimeInput = z.infer<typeof updateShowtimeSchema>;
