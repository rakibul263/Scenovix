import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { branches } from './branches';
import {
  notificationCategoryEnum,
  notificationChannelEnum,
  notificationDeliveryStatusEnum,
} from './enums';
import { users } from './users';

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    channel: notificationChannelEnum('channel').notNull(),
    category: notificationCategoryEnum('category').default('SYSTEM_ALERT').notNull(),
    type: varchar('type', { length: 80 }).notNull(),
    title: varchar('title', { length: 200 }),
    message: text('message'),
    relatedEntityType: varchar('related_entity_type', { length: 64 }),
    relatedEntityId: varchar('related_entity_id', { length: 128 }),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    isRead: boolean('is_read').default(false).notNull(),
    readAt: timestamp('read_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    deliveryStatus: notificationDeliveryStatusEnum('delivery_status')
      .default('DELIVERED')
      .notNull(),
    deliveryAttempts: integer('delivery_attempts').default(1).notNull(),
    lastError: text('last_error'),
    idempotencyKey: varchar('idempotency_key', { length: 160 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('notifications_idempotency_unique_idx')
      .on(table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`),
    index('notifications_user_read_created_idx').on(table.userId, table.isRead, table.createdAt),
    index('notifications_user_category_created_idx').on(
      table.userId,
      table.category,
      table.createdAt,
    ),
    index('notifications_type_idx').on(table.type),
  ],
);
