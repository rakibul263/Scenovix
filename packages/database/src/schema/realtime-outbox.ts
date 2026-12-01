import { sql } from 'drizzle-orm';
import {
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
import { realtimeOutboxStatusEnum } from './enums';
import { showtimes } from './showtimes';

export const realtimeOutboxEvents = pgTable(
  'realtime_outbox_events',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    eventType: varchar('event_type', { length: 100 }).notNull(),
    schemaVersion: integer('schema_version').default(1).notNull(),
    aggregateType: varchar('aggregate_type', { length: 64 }).notNull(),
    aggregateId: varchar('aggregate_id', { length: 128 }).notNull(),
    sequenceNumber: integer('sequence_number'),
    branchId: uuid('branch_id').references(() => branches.id, { onDelete: 'set null' }),
    showtimeId: uuid('showtime_id').references(() => showtimes.id, { onDelete: 'set null' }),
    targetRooms: jsonb('target_rooms').$type<string[]>().notNull(),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull(),
    correlationId: varchar('correlation_id', { length: 128 }),
    idempotencyKey: varchar('idempotency_key', { length: 160 }),
    status: realtimeOutboxStatusEnum('status').default('PENDING').notNull(),
    attempts: integer('attempts').default(0).notNull(),
    maxAttempts: integer('max_attempts').default(5).notNull(),
    nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).defaultNow().notNull(),
    deliveredAt: timestamp('delivered_at', { withTimezone: true }),
    failedAt: timestamp('failed_at', { withTimezone: true }),
    lastError: text('last_error'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    uniqueIndex('realtime_outbox_idempotency_unique_idx')
      .on(table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`),
    index('realtime_outbox_poll_idx').on(table.status, table.nextAttemptAt, table.createdAt),
    index('realtime_outbox_aggregate_idx').on(table.aggregateType, table.aggregateId),
    index('realtime_outbox_branch_created_idx').on(table.branchId, table.createdAt),
  ],
);
