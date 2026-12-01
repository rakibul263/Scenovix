import { sql } from 'drizzle-orm';
import {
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

import { userStatusEnum } from './enums';

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: varchar('email', { length: 255 }),
    phone: varchar('phone', { length: 32 }),
    status: userStatusEnum('status').default('PENDING_VERIFICATION').notNull(),
    tokenVersion: integer('token_version').default(1).notNull(),
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    phoneVerifiedAt: timestamp('phone_verified_at', { withTimezone: true }),
    lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
    deactivatedAt: timestamp('deactivated_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('users_email_unique_idx')
      .on(sql`lower(${table.email})`)
      .where(sql`${table.email} IS NOT NULL`),
    uniqueIndex('users_phone_unique_idx')
      .on(table.phone)
      .where(sql`${table.phone} IS NOT NULL`),
    index('users_status_idx').on(table.status),
    check(
      'users_contact_required_chk',
      sql`${table.email} IS NOT NULL OR ${table.phone} IS NOT NULL`,
    ),
    check('users_token_version_positive_chk', sql`${table.tokenVersion} >= 1`),
  ],
);

export const userProfiles = pgTable(
  'user_profiles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    firstName: varchar('first_name', { length: 100 }).notNull(),
    lastName: varchar('last_name', { length: 100 }).notNull(),
    displayName: varchar('display_name', { length: 150 }),
    avatarUrl: text('avatar_url'),
    dateOfBirth: date('date_of_birth'),
    preferredLanguage: varchar('preferred_language', { length: 16 }).default('en').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [uniqueIndex('user_profiles_user_id_unique_idx').on(table.userId)],
);
