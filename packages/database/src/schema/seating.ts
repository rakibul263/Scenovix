import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import {
  layoutElementOrientationEnum,
  layoutElementTypeEnum,
  layoutVersionStatusEnum,
  seatStatusEnum,
  sectionTypeEnum,
} from './enums';
import { screens } from './screens';
import { users } from './users';

export interface LayoutViewportConfig {
  coordinateSystem: 'NORMALIZED_TOP_LEFT' | 'METERS_SCREEN_ORIGIN';
  viewerEyeHeight: number;
  rowTierRise: number;
  screenElevationZ: number;
}

export interface AisleConfiguration {
  walkwayLeftWidth?: number;
  walkwayRightWidth?: number;
  aisleAfterColumns?: number[];
  gapWidth?: number;
}

export const seatCategories = pgTable(
  'seat_categories',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 64 }).notNull(),
    name: varchar('name', { length: 80 }).notNull(),
    categoryType: varchar('category_type', { length: 32 }).default('CUSTOM').notNull(),
    description: text('description'),
    colorHex: varchar('color_hex', { length: 16 }),
    basePriceMultiplier: numeric('base_price_multiplier', { precision: 5, scale: 2 })
      .default('1.00')
      .notNull(),
    isAccessibleDefault: boolean('is_accessible_default').default(false).notNull(),
    isSellable: boolean('is_sellable').default(true).notNull(),
    isActive: boolean('is_active').default(true).notNull(),
    displayOrder: integer('display_order').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('seat_categories_code_unique_idx').on(table.code),
    check('seat_categories_multiplier_positive_chk', sql`${table.basePriceMultiplier} > 0`),
  ],
);

export const screenLayoutVersions = pgTable(
  'screen_layout_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    screenId: uuid('screen_id')
      .notNull()
      .references(() => screens.id, { onDelete: 'restrict' }),
    versionNumber: integer('version_number').notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    status: layoutVersionStatusEnum('status').default('DRAFT').notNull(),
    isCurrentPublished: boolean('is_current_published').default(false).notNull(),
    sourceVersionId: uuid('source_version_id'),
    lockVersion: integer('lock_version').default(1).notNull(),
    // Derived cache of active sellable seats in this layout version; authoritative count is COUNT(seats).
    totalCapacity: integer('total_capacity').default(0).notNull(),
    coordinateUnit: varchar('coordinate_unit', { length: 24 }).default('NORMALIZED').notNull(),
    stageWidth: numeric('stage_width', { precision: 8, scale: 3 }).default('100.000').notNull(),
    stageDepth: numeric('stage_depth', { precision: 8, scale: 3 }).default('100.000').notNull(),
    layoutConfig: jsonb('layout_config').$type<LayoutViewportConfig>().notNull(),
    notes: text('notes'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique('screen_layout_versions_id_screen_unique').on(table.id, table.screenId),
    uniqueIndex('screen_layout_versions_screen_version_unique_idx').on(
      table.screenId,
      table.versionNumber,
    ),
    uniqueIndex('screen_layout_versions_current_published_unique_idx')
      .on(table.screenId)
      .where(sql`${table.isCurrentPublished} = true`),
    index('screen_layout_versions_screen_status_idx').on(table.screenId, table.status),
    check('screen_layout_versions_version_positive_chk', sql`${table.versionNumber} > 0`),
    check('screen_layout_versions_lock_positive_chk', sql`${table.lockVersion} >= 1`),
    check('screen_layout_versions_capacity_nonnegative_chk', sql`${table.totalCapacity} >= 0`),
    check('screen_layout_versions_stage_width_positive_chk', sql`${table.stageWidth} > 0`),
    check('screen_layout_versions_stage_depth_positive_chk', sql`${table.stageDepth} > 0`),
  ],
);

export const seatingSections = pgTable(
  'seating_sections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    layoutVersionId: uuid('layout_version_id')
      .notNull()
      .references(() => screenLayoutVersions.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 100 }).notNull(),
    sectionCode: varchar('section_code', { length: 32 }).notNull(),
    sectionType: sectionTypeEnum('section_type').notNull(),
    customTypeLabel: varchar('custom_type_label', { length: 64 }),
    displayOrder: integer('display_order').notNull(),
    xPosition: numeric('x_position', { precision: 8, scale: 4 }).notNull(),
    yPosition: numeric('y_position', { precision: 8, scale: 4 }).notNull(),
    width: numeric('width', { precision: 8, scale: 4 }).notNull(),
    height: numeric('height', { precision: 8, scale: 4 }).notNull(),
    horizontalSpacing: numeric('horizontal_spacing', { precision: 8, scale: 4 })
      .default('0.0000')
      .notNull(),
    verticalSpacing: numeric('vertical_spacing', { precision: 8, scale: 4 })
      .default('0.0000')
      .notNull(),
    aisleConfiguration: jsonb('aisle_configuration').$type<AisleConfiguration>(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique('seating_sections_id_layout_unique').on(table.id, table.layoutVersionId),
    uniqueIndex('seating_sections_layout_code_unique_idx').on(
      table.layoutVersionId,
      table.sectionCode,
    ),
    uniqueIndex('seating_sections_layout_order_unique_idx').on(
      table.layoutVersionId,
      table.displayOrder,
    ),
    check('seating_sections_display_order_nonnegative_chk', sql`${table.displayOrder} >= 0`),
    check('seating_sections_width_positive_chk', sql`${table.width} > 0`),
    check('seating_sections_height_positive_chk', sql`${table.height} > 0`),
  ],
);

export const seatRows = pgTable(
  'seat_rows',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    layoutVersionId: uuid('layout_version_id')
      .notNull()
      .references(() => screenLayoutVersions.id, { onDelete: 'cascade' }),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => seatingSections.id, { onDelete: 'cascade' }),
    rowLabel: varchar('row_label', { length: 16 }).notNull(),
    rowOrder: integer('row_order').notNull(),
    xPosition: numeric('x_position', { precision: 8, scale: 4 }).notNull(),
    yPosition: numeric('y_position', { precision: 8, scale: 4 }).notNull(),
    elevationZ: numeric('elevation_z', { precision: 8, scale: 4 }).default('0.0000').notNull(),
    seatSpacing: numeric('seat_spacing', { precision: 8, scale: 4 }).default('1.0000').notNull(),
    rowSpacing: numeric('row_spacing', { precision: 8, scale: 4 }).default('1.0000').notNull(),
    rowCurve: numeric('row_curve', { precision: 8, scale: 4 }).default('0.0000').notNull(),
    alignment: varchar('alignment', { length: 24 }).default('CENTER').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique('seat_rows_id_layout_section_unique').on(
      table.id,
      table.layoutVersionId,
      table.sectionId,
    ),
    foreignKey({
      name: 'seat_rows_section_layout_fk',
      columns: [table.sectionId, table.layoutVersionId],
      foreignColumns: [seatingSections.id, seatingSections.layoutVersionId],
    }).onDelete('cascade'),
    uniqueIndex('seat_rows_section_label_unique_idx').on(table.sectionId, table.rowLabel),
    uniqueIndex('seat_rows_section_order_unique_idx').on(table.sectionId, table.rowOrder),
    check('seat_rows_order_nonnegative_chk', sql`${table.rowOrder} >= 0`),
    check('seat_rows_spacing_positive_chk', sql`${table.seatSpacing} > 0`),
    check('seat_rows_row_spacing_positive_chk', sql`${table.rowSpacing} > 0`),
  ],
);

export const seats = pgTable(
  'seats',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    layoutVersionId: uuid('layout_version_id')
      .notNull()
      .references(() => screenLayoutVersions.id, { onDelete: 'cascade' }),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => seatingSections.id, { onDelete: 'cascade' }),
    rowId: uuid('row_id')
      .notNull()
      .references(() => seatRows.id, { onDelete: 'cascade' }),
    seatNumber: integer('seat_number').notNull(),
    seatLabel: varchar('seat_label', { length: 24 }).notNull(),
    stableSeatKey: varchar('stable_seat_key', { length: 64 }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => seatCategories.id, { onDelete: 'restrict' }),
    xPosition: numeric('x_position', { precision: 8, scale: 4 }).notNull(),
    yPosition: numeric('y_position', { precision: 8, scale: 4 }).notNull(),
    zPosition: numeric('z_position', { precision: 8, scale: 4 }).default('0.0000').notNull(),
    rotation: numeric('rotation', { precision: 7, scale: 3 }).default('0.000').notNull(),
    isAccessible: boolean('is_accessible').default(false).notNull(),
    isSellable: boolean('is_sellable').default(true).notNull(),
    accessibilityType: varchar('accessibility_type', { length: 48 }),
    companionSeatLabel: varchar('companion_seat_label', { length: 24 }),
    accessibilityNotes: text('accessibility_notes'),
    status: seatStatusEnum('status').default('ACTIVE').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    unique('seats_id_layout_unique').on(table.id, table.layoutVersionId),
    foreignKey({
      name: 'seats_row_layout_section_fk',
      columns: [table.rowId, table.layoutVersionId, table.sectionId],
      foreignColumns: [seatRows.id, seatRows.layoutVersionId, seatRows.sectionId],
    }).onDelete('cascade'),
    uniqueIndex('seats_layout_label_unique_idx').on(table.layoutVersionId, table.seatLabel),
    uniqueIndex('seats_row_number_unique_idx').on(table.rowId, table.seatNumber),
    index('seats_layout_category_idx').on(table.layoutVersionId, table.categoryId),
    check('seats_number_positive_chk', sql`${table.seatNumber} > 0`),
    check('seats_x_nonnegative_chk', sql`${table.xPosition} >= 0`),
    check('seats_y_nonnegative_chk', sql`${table.yPosition} >= 0`),
    check('seats_rotation_range_chk', sql`${table.rotation} >= -360 AND ${table.rotation} <= 360`),
  ],
);

export const layoutElements = pgTable(
  'layout_elements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    layoutVersionId: uuid('layout_version_id')
      .notNull()
      .references(() => screenLayoutVersions.id, { onDelete: 'cascade' }),
    elementType: layoutElementTypeEnum('element_type').notNull(),
    label: varchar('label', { length: 80 }).notNull(),
    orientation: layoutElementOrientationEnum('orientation').default('NONE').notNull(),
    xPosition: numeric('x_position', { precision: 8, scale: 4 }).notNull(),
    yPosition: numeric('y_position', { precision: 8, scale: 4 }).notNull(),
    width: numeric('width', { precision: 8, scale: 4 }).notNull(),
    height: numeric('height', { precision: 8, scale: 4 }).notNull(),
    rotation: numeric('rotation', { precision: 7, scale: 3 }).default('0.000').notNull(),
    metadata: jsonb('metadata').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('layout_elements_layout_idx').on(table.layoutVersionId),
    check('layout_elements_x_nonnegative_chk', sql`${table.xPosition} >= 0`),
    check('layout_elements_y_nonnegative_chk', sql`${table.yPosition} >= 0`),
    check('layout_elements_width_positive_chk', sql`${table.width} > 0`),
    check('layout_elements_height_positive_chk', sql`${table.height} > 0`),
  ],
);

export const layoutPublicationHistory = pgTable(
  'layout_publication_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    screenId: uuid('screen_id')
      .notNull()
      .references(() => screens.id, { onDelete: 'restrict' }),
    layoutVersionId: uuid('layout_version_id')
      .notNull()
      .references(() => screenLayoutVersions.id, { onDelete: 'restrict' }),
    previousVersionId: uuid('previous_version_id').references(() => screenLayoutVersions.id, {
      onDelete: 'set null',
    }),
    publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
    totalCapacity: integer('total_capacity').notNull(),
    categoryBreakdown: jsonb('category_breakdown')
      .$type<Array<{ categoryId: string; code: string; name: string; count: number }>>()
      .notNull(),
    notes: text('notes'),
    publishedAt: timestamp('published_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('layout_publication_history_screen_idx').on(table.screenId, table.publishedAt),
    uniqueIndex('layout_publication_history_version_unique_idx').on(table.layoutVersionId),
  ],
);
