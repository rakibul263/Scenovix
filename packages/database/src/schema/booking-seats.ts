import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  numeric,
  pgTable,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

import { bookings } from './bookings';
import { showtimeSeats } from './inventory';
import { seats } from './seating';
import { showtimes } from './showtimes';

export const bookingSeats = pgTable(
  'booking_seats',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    bookingId: uuid('booking_id')
      .notNull()
      .references(() => bookings.id, { onDelete: 'cascade' }),
    showtimeId: uuid('showtime_id')
      .notNull()
      .references(() => showtimes.id, { onDelete: 'restrict' }),
    showtimeSeatId: uuid('showtime_seat_id')
      .notNull()
      .references(() => showtimeSeats.id, { onDelete: 'restrict' }),
    seatId: uuid('seat_id')
      .notNull()
      .references(() => seats.id, { onDelete: 'restrict' }),
    seatLabelSnapshot: varchar('seat_label_snapshot', { length: 24 }).notNull(),
    rowLabelSnapshot: varchar('row_label_snapshot', { length: 16 }),
    sectionNameSnapshot: varchar('section_name_snapshot', { length: 100 }),
    categoryNameSnapshot: varchar('category_name_snapshot', { length: 80 }).notNull(),
    unitPriceSnapshot: numeric('unit_price_snapshot', { precision: 12, scale: 2 }),
    ticketPrice: numeric('ticket_price', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).default('USD').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex('booking_seats_booking_seat_unique_idx').on(table.bookingId, table.seatId),
    foreignKey({
      name: 'booking_seats_booking_showtime_fk',
      columns: [table.bookingId, table.showtimeId],
      foreignColumns: [bookings.id, bookings.showtimeId],
    }).onDelete('cascade'),
    foreignKey({
      name: 'booking_seats_showtime_seat_fk',
      columns: [table.showtimeSeatId, table.showtimeId, table.seatId],
      foreignColumns: [showtimeSeats.id, showtimeSeats.showtimeId, showtimeSeats.seatId],
    }).onDelete('restrict'),
    index('booking_seats_showtime_seat_idx').on(table.showtimeId, table.seatId),
    check('booking_seats_price_nonnegative_chk', sql`${table.ticketPrice} >= 0`),
  ],
);
