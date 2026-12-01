import { z } from 'zod';

export const CINEMA_STATUS_VALUES = ['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'ARCHIVED'] as const;
export const SCREEN_STATUS_VALUES = ['ACTIVE', 'INACTIVE', 'MAINTENANCE'] as const;
export const SCREEN_TYPE_VALUES = [
  'STANDARD_2D',
  'DIGITAL_3D',
  'IMAX',
  'DOLBY_ATMOS',
  'VIP_LOUNGE',
  'FOUR_DX',
  'PREMIUM',
  'CUSTOM',
] as const;
export const SCREEN_ORIENTATION_VALUES = [
  'FRONT_CENTER',
  'ANGLED_LEFT',
  'ANGLED_RIGHT',
  'CURVED',
  'CUSTOM',
] as const;
export const SECTION_TYPE_VALUES = ['LEFT', 'CENTER', 'RIGHT', 'BALCONY', 'CUSTOM'] as const;
export const ROW_ALIGNMENT_VALUES = ['LEFT', 'CENTER', 'RIGHT', 'JUSTIFY'] as const;
export const SEAT_STATUS_VALUES = ['ACTIVE', 'BLOCKED', 'REMOVED'] as const;
export const LAYOUT_ELEMENT_TYPE_VALUES = [
  'AISLE',
  'WALKWAY',
  'ACCESSIBLE_SPACE',
  'EXIT',
  'STAIRS',
  'CUSTOM',
] as const;
export const LAYOUT_ELEMENT_ORIENTATION_VALUES = ['HORIZONTAL', 'VERTICAL', 'NONE'] as const;

const optionalTrimmed = (max: number) => z.string().trim().max(max).optional().or(z.literal(''));

export const createCinemaSchema = z.object({
  branchId: z.string().uuid('Select a valid branch'),
  name: z.string().trim().min(2, 'Cinema name is required').max(150),
  code: z
    .string()
    .trim()
    .min(2, 'Cinema code is required')
    .max(32)
    .regex(/^[A-Z0-9_-]+$/i, 'Code may contain letters, numbers, hyphens, and underscores'),
  locationWithinBranch: optionalTrimmed(150),
  description: optionalTrimmed(2000),
  status: z.enum(['ACTIVE', 'INACTIVE', 'MAINTENANCE']).default('ACTIVE'),
});

export const updateCinemaSchema = createCinemaSchema.partial().omit({ branchId: true });

export const createScreenSchema = z.object({
  branchId: z.string().uuid('Select a valid branch'),
  cinemaId: z.string().uuid('Select a valid cinema'),
  name: z.string().trim().min(2, 'Screen name is required').max(100),
  code: z
    .string()
    .trim()
    .min(2, 'Screen code is required')
    .max(32)
    .regex(/^[A-Z0-9_-]+$/i, 'Code may contain letters, numbers, hyphens, and underscores'),
  screenNumber: z.coerce.number().int().min(1).max(999).optional(),
  screenType: z.enum(SCREEN_TYPE_VALUES).default('STANDARD_2D'),
  customTypeLabel: optionalTrimmed(64),
  description: optionalTrimmed(2000),
  orientation: z.enum(SCREEN_ORIENTATION_VALUES).default('FRONT_CENTER'),
  screenWidth: z.coerce.number().positive('Screen width must be positive').max(200).default(14),
  screenHeight: z.coerce.number().positive('Screen height must be positive').max(100).default(7.5),
  defaultTurnaroundMinutes: z.coerce.number().int().min(0).max(240).default(20),
  status: z.enum(SCREEN_STATUS_VALUES).default('ACTIVE'),
});

export const updateScreenSchema = createScreenSchema
  .partial()
  .omit({ branchId: true, cinemaId: true });

export const createSeatCategorySchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Category code is required')
    .max(64)
    .regex(/^[A-Z0-9_-]+$/i, 'Code may contain letters, numbers, hyphens, and underscores'),
  name: z.string().trim().min(2, 'Category name is required').max(80),
  categoryType: z.string().trim().min(2).max(32).default('CUSTOM'),
  description: optionalTrimmed(1000),
  colorHex: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Use #RRGGBB hex color format'),
  basePriceMultiplier: z.coerce.number().positive().max(20).default(1),
  isAccessibleDefault: z.boolean().default(false),
  isSellable: z.boolean().default(true),
  isActive: z.boolean().default(true),
  displayOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const updateSeatCategorySchema = createSeatCategorySchema.partial();

export const layoutSeatInputSchema = z.object({
  id: z.string().uuid(),
  stableSeatKey: z.string().trim().max(64).nullable().optional(),
  sectionId: z.string().uuid().optional(),
  rowId: z.string().uuid().optional(),
  seatNumber: z.number().int().min(1).max(999),
  seatLabel: z.string().trim().min(1).max(24),
  categoryId: z.string().uuid(),
  xPosition: z.number().min(0),
  yPosition: z.number().min(0),
  zPosition: z.number().default(0),
  rotation: z.number().min(-360).max(360).default(0),
  isAccessible: z.boolean().default(false),
  isSellable: z.boolean().default(true),
  accessibilityType: z.string().trim().max(48).nullable().optional(),
  companionSeatLabel: z.string().trim().max(24).nullable().optional(),
  accessibilityNotes: z.string().trim().max(500).nullable().optional(),
  status: z.enum(SEAT_STATUS_VALUES).default('ACTIVE'),
});

export const layoutRowInputSchema = z.object({
  id: z.string().uuid(),
  sectionId: z.string().uuid().optional(),
  rowLabel: z.string().trim().min(1).max(16),
  rowOrder: z.number().int().min(0),
  xPosition: z.number().min(0),
  yPosition: z.number().min(0),
  elevationZ: z.number().default(0),
  seatSpacing: z.number().positive().max(100).default(2.6),
  rowSpacing: z.number().positive().max(100).default(3.2),
  rowCurve: z.number().min(-50).max(50).default(0),
  alignment: z.enum(ROW_ALIGNMENT_VALUES).default('CENTER'),
  seats: z.array(layoutSeatInputSchema),
});

export const layoutSectionInputSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(100),
  sectionCode: z.string().trim().min(1).max(32),
  sectionType: z.enum(SECTION_TYPE_VALUES).default('CUSTOM'),
  customTypeLabel: z.string().trim().max(64).nullable().optional(),
  displayOrder: z.number().int().min(0),
  xPosition: z.number().min(0),
  yPosition: z.number().min(0),
  width: z.number().positive(),
  height: z.number().positive(),
  horizontalSpacing: z.number().min(0).max(100).default(0),
  verticalSpacing: z.number().min(0).max(100).default(0),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
  rows: z.array(layoutRowInputSchema),
});

export const layoutNonSeatElementInputSchema = z.object({
  id: z.string().uuid(),
  elementType: z.enum(LAYOUT_ELEMENT_TYPE_VALUES),
  label: z.string().trim().min(1).max(80),
  orientation: z.enum(LAYOUT_ELEMENT_ORIENTATION_VALUES).default('NONE'),
  xPosition: z.number().min(0),
  yPosition: z.number().min(0),
  width: z.number().positive(),
  height: z.number().positive(),
  rotation: z.number().min(-360).max(360).default(0),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

export const saveLayoutDraftSchema = z.object({
  versionName: z.string().trim().min(2).max(120).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
  expectedLockVersion: z.number().int().min(1).optional(),
  stageWidth: z.number().positive().max(2000).default(120),
  stageDepth: z.number().positive().max(2000).default(100),
  sections: z.array(layoutSectionInputSchema),
  elements: z.array(layoutNonSeatElementInputSchema).default([]),
});

export const publishLayoutSchema = z.object({
  expectedLockVersion: z.number().int().min(1).optional(),
  versionName: z.string().trim().min(2).max(120).optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export type CreateCinemaInput = z.input<typeof createCinemaSchema>;
export type UpdateCinemaInput = z.input<typeof updateCinemaSchema>;
export type CreateScreenInput = z.input<typeof createScreenSchema>;
export type UpdateScreenInput = z.input<typeof updateScreenSchema>;
export type CreateSeatCategoryInput = z.input<typeof createSeatCategorySchema>;
export type UpdateSeatCategoryInput = z.input<typeof updateSeatCategorySchema>;
export type SaveLayoutDraftInput = z.input<typeof saveLayoutDraftSchema>;
export type PublishLayoutInput = z.input<typeof publishLayoutSchema>;
