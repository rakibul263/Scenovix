import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { branches } from './branches';
import { movieMediaTypeEnum, movieStatusEnum } from './enums';

export const genres = pgTable(
  'genres',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    name: varchar('name', { length: 80 }).notNull(),
    slug: varchar('slug', { length: 80 }).notNull(),
    description: text('description'),
    isActive: boolean('is_active').default(true).notNull(),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('genres_name_unique_idx').on(table.name),
    uniqueIndex('genres_slug_unique_idx').on(table.slug),
    index('genres_active_idx').on(table.isActive),
  ],
);

export const movies = pgTable(
  'movies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    title: varchar('title', { length: 255 }).notNull(),
    originalTitle: varchar('original_title', { length: 255 }),
    slug: varchar('slug', { length: 255 }).notNull(),
    description: text('description'),
    fullSynopsis: text('full_synopsis'),
    durationMinutes: integer('duration_minutes').notNull(),
    releaseDate: date('release_date'),
    endDate: date('end_date'),
    language: varchar('language', { length: 64 }).notNull(),
    supportedLanguages: text('supported_languages')
      .array()
      .default(sql`ARRAY[]::text[]`)
      .notNull(),
    subtitleLanguages: text('subtitle_languages')
      .array()
      .default(sql`ARRAY[]::text[]`)
      .notNull(),
    productionCountry: varchar('production_country', { length: 100 }),
    ageRating: varchar('age_rating', { length: 32 }),
    ageRatingSystem: varchar('age_rating_system', { length: 64 }),
    director: varchar('director', { length: 150 }),
    status: movieStatusEnum('status').default('DRAFT').notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('movies_slug_unique_idx').on(table.slug),
    index('movies_status_release_idx').on(table.status, table.releaseDate),
    index('movies_language_idx').on(table.language),
    check('movies_duration_positive_chk', sql`${table.durationMinutes} > 0`),
    check(
      'movies_end_after_release_chk',
      sql`${table.endDate} IS NULL OR ${table.releaseDate} IS NULL OR ${table.endDate} >= ${table.releaseDate}`,
    ),
  ],
);

export const movieMedia = pgTable(
  'movie_media',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    movieId: uuid('movie_id')
      .notNull()
      .references(() => movies.id, { onDelete: 'cascade' }),
    mediaType: movieMediaTypeEnum('media_type').notNull(),
    url: text('url').notNull(),
    storageProvider: varchar('storage_provider', { length: 32 }).default('EXTERNAL_URL').notNull(),
    storageKey: varchar('storage_key', { length: 255 }),
    mimeType: varchar('mime_type', { length: 120 }),
    fileSizeBytes: integer('file_size_bytes'),
    altText: varchar('alt_text', { length: 255 }),
    displayOrder: integer('display_order').default(0).notNull(),
    isPrimary: boolean('is_primary').default(false).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('movie_media_movie_type_idx').on(table.movieId, table.mediaType),
    check('movie_media_order_nonnegative_chk', sql`${table.displayOrder} >= 0`),
    check(
      'movie_media_file_size_nonnegative_chk',
      sql`${table.fileSizeBytes} IS NULL OR ${table.fileSizeBytes} >= 0`,
    ),
  ],
);

export const movieCast = pgTable(
  'movie_cast',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    movieId: uuid('movie_id')
      .notNull()
      .references(() => movies.id, { onDelete: 'cascade' }),
    personName: varchar('person_name', { length: 150 }).notNull(),
    characterName: varchar('character_name', { length: 150 }),
    creditType: varchar('credit_type', { length: 16 }).default('CAST').notNull(),
    roleType: varchar('role_type', { length: 64 }).default('ACTOR').notNull(),
    biography: text('biography'),
    billingOrder: integer('billing_order').default(0).notNull(),
    profileImageUrl: text('profile_image_url'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('movie_cast_movie_order_idx').on(table.movieId, table.billingOrder),
    check('movie_cast_billing_nonnegative_chk', sql`${table.billingOrder} >= 0`),
  ],
);

export const movieGenres = pgTable(
  'movie_genres',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    movieId: uuid('movie_id')
      .notNull()
      .references(() => movies.id, { onDelete: 'cascade' }),
    genreId: uuid('genre_id')
      .notNull()
      .references(() => genres.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('movie_genres_movie_genre_unique_idx').on(table.movieId, table.genreId),
    index('movie_genres_genre_id_idx').on(table.genreId),
  ],
);

export const movieBranches = pgTable(
  'movie_branches',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    movieId: uuid('movie_id')
      .notNull()
      .references(() => movies.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id')
      .notNull()
      .references(() => branches.id, { onDelete: 'cascade' }),
    isAvailable: boolean('is_available').default(true).notNull(),
    branchStatus: varchar('branch_status', { length: 32 }).default('PUBLISHED').notNull(),
    availableFrom: timestamp('available_from', { withTimezone: true }),
    availableUntil: timestamp('available_until', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('movie_branches_movie_branch_unique_idx').on(table.movieId, table.branchId),
    index('movie_branches_branch_available_idx').on(table.branchId, table.isAvailable),
    check(
      'movie_branches_window_valid_chk',
      sql`${table.availableUntil} IS NULL OR ${table.availableFrom} IS NULL OR ${table.availableUntil} > ${table.availableFrom}`,
    ),
  ],
);
