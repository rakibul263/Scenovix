import { randomBytes } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';
import {
  and,
  asc,
  bookings,
  bookingSeats,
  branches,
  branchSettings,
  eq,
  sql,
  tickets,
  ticketStatusHistory,
} from '@scenovix/database';
import type { TicketStatusValue } from '@scenovix/shared';

import { DatabaseService } from '../../database/database.service';
import type { DbExecutor } from '../inventory/inventory-initialization.service';
import { TicketCredentialService } from './ticket-credential.service';
import { computeEntryWindowBounds } from './ticket-entry-policy';
import { TicketStateMachineService } from './ticket-state-machine.service';

export interface IssueTicketsWithinTxResult {
  bookingId: string;
  bookingReference: string;
  branchName: string;
  movieTitle: string;
  customerId: string | null;
  showtimeStart: string | null;
  newlyIssuedCount: number;
  ticketNumbers: string[];
}

function generateTicketNumber(): string {
  return `TCK-${randomBytes(5).toString('hex').toUpperCase()}`;
}

@Injectable()
export class TicketIssuanceService {
  private readonly logger = new Logger(TicketIssuanceService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly credentialService: TicketCredentialService,
    private readonly stateMachine: TicketStateMachineService,
  ) {}

  /**
   * Authoritatively and idempotently issues one unique digital ticket per seat
   * inside the same database transaction that confirms the booking.
   */
  async issueTicketsForBookingWithinTx(
    tx: DbExecutor,
    bookingId: string,
    opts: {
      actorType: string;
      actorUserId?: string | null;
      correlationId?: string | null;
    },
  ): Promise<IssueTicketsWithinTxResult | null> {
    const [bookingRow] = await tx
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!bookingRow || bookingRow.status !== 'CONFIRMED') {
      return null;
    }

    const seatRows = await tx
      .select()
      .from(bookingSeats)
      .where(eq(bookingSeats.bookingId, bookingRow.id))
      .orderBy(asc(bookingSeats.seatLabelSnapshot), asc(bookingSeats.createdAt));

    if (seatRows.length === 0) {
      return null;
    }

    const [branchRow] = await tx
      .select({
        name: branches.name,
        timezone: branches.timezone,
      })
      .from(branches)
      .where(eq(branches.id, bookingRow.branchId))
      .limit(1);

    const [settingsRow] = await tx
      .select({
        entryInstructions: branchSettings.entryInstructions,
      })
      .from(branchSettings)
      .where(eq(branchSettings.branchId, bookingRow.branchId))
      .limit(1);

    const existingTickets = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.bookingId, bookingRow.id));

    const existingBySeatId = new Set(existingTickets.map((t) => t.bookingSeatId));
    const ticketNumbers: string[] = existingTickets.map((t) => t.ticketNumber);
    let newlyIssuedCount = 0;

    const showtimeStart = bookingRow.showtimeStartSnapshot ?? new Date();
    const showtimeEnd =
      bookingRow.showtimeEndSnapshot ?? new Date(showtimeStart.getTime() + 2 * 60 * 60_000);
    const branchName = bookingRow.branchNameSnapshot ?? branchRow?.name ?? 'Scenovix Branch';
    const branchTimezone = bookingRow.branchTimezoneSnapshot ?? branchRow?.timezone ?? 'Asia/Dhaka';
    const movieTitle = bookingRow.movieTitleSnapshot ?? 'Scenovix Screening';

    for (const seatRow of seatRows) {
      if (existingBySeatId.has(seatRow.id)) {
        continue;
      }

      const credential = this.credentialService.generateIssuedCredential();
      const ticketNumber = generateTicketNumber();

      const inserted = await tx
        .insert(tickets)
        .values({
          ticketNumber,
          bookingId: bookingRow.id,
          bookingSeatId: seatRow.id,
          customerId: bookingRow.customerId,
          branchId: bookingRow.branchId,
          showtimeId: bookingRow.showtimeId,
          seatId: seatRow.seatId,
          qrCodeTokenHash: credential.tokenHash,
          qrCodeCredentialCiphertext: credential.encryptedCredential,
          bookingReferenceSnapshot: bookingRow.bookingReference,
          guestNameSnapshot: bookingRow.customerNameSnapshot,
          movieTitleSnapshot: movieTitle,
          posterUrlSnapshot: bookingRow.posterUrlSnapshot,
          branchNameSnapshot: branchName,
          branchTimezoneSnapshot: branchTimezone,
          cinemaNameSnapshot: bookingRow.cinemaNameSnapshot ?? 'Scenovix Cinema',
          screenNameSnapshot: bookingRow.screenNameSnapshot ?? 'Main Screen',
          showtimeStartSnapshot: showtimeStart,
          showtimeEndSnapshot: showtimeEnd,
          seatLabelSnapshot: seatRow.seatLabelSnapshot,
          seatCategorySnapshot: seatRow.categoryNameSnapshot,
          entryInstructionsSnapshot: settingsRow?.entryInstructions ?? null,
          status: 'ISSUED',
        })
        .onConflictDoNothing({ target: tickets.bookingSeatId })
        .returning();

      const insertedTicket = inserted[0];
      if (!insertedTicket) {
        continue;
      }

      newlyIssuedCount += 1;
      ticketNumbers.push(insertedTicket.ticketNumber);

      await tx.insert(ticketStatusHistory).values({
        ticketId: insertedTicket.id,
        branchId: insertedTicket.branchId,
        fromStatus: null,
        toStatus: 'ISSUED',
        actorType: opts.actorType,
        changedByUserId: opts.actorUserId ?? null,
        reason: `Digital ticket issued upon ${bookingRow.channel} booking confirmation.`,
        correlationId: opts.correlationId ?? bookingRow.bookingReference,
      });
    }

    return {
      bookingId: bookingRow.id,
      bookingReference: bookingRow.bookingReference,
      branchName,
      movieTitle,
      customerId: bookingRow.customerId,
      showtimeStart: showtimeStart.toISOString(),
      newlyIssuedCount,
      ticketNumbers,
    };
  }

  async hasCheckedInTicketsWithinTx(tx: DbExecutor, bookingId: string): Promise<boolean> {
    const [row] = await tx
      .select({ id: tickets.id })
      .from(tickets)
      .where(and(eq(tickets.bookingId, bookingId), eq(tickets.status, 'CHECKED_IN')))
      .limit(1);

    return Boolean(row);
  }

  /**
   * Transitions unconsumed ISSUED tickets when a booking is cancelled or fully refunded.
   * Already CHECKED_IN tickets are never reverted to ISSUED or revoked silently.
   */
  async syncBookingTicketsWithinTx(
    tx: DbExecutor,
    params: {
      bookingId: string;
      targetTicketStatus: Extract<TicketStatusValue, 'CANCELLED' | 'REFUNDED' | 'EXPIRED'>;
      actorType: string;
      actorUserId?: string | null;
      reason: string;
      correlationId?: string | null;
      dbNow: Date;
    },
  ): Promise<string[]> {
    const lockedRows = await tx
      .select()
      .from(tickets)
      .where(eq(tickets.bookingId, params.bookingId))
      .for('update');

    const updatedIds: string[] = [];
    for (const row of lockedRows) {
      if (row.status !== 'ISSUED') {
        continue;
      }
      if (
        !this.stateMachine.canTransition(row.status as TicketStatusValue, params.targetTicketStatus)
      ) {
        continue;
      }

      await tx
        .update(tickets)
        .set({
          status: params.targetTicketStatus,
          qrCodeCredentialCiphertext: null,
          credentialRevokedAt: params.dbNow,
          revocationReason: params.reason,
          cancelledAt: params.targetTicketStatus === 'CANCELLED' ? params.dbNow : row.cancelledAt,
          refundedAt: params.targetTicketStatus === 'REFUNDED' ? params.dbNow : row.refundedAt,
          expiredAt: params.targetTicketStatus === 'EXPIRED' ? params.dbNow : row.expiredAt,
        })
        .where(and(eq(tickets.id, row.id), eq(tickets.status, 'ISSUED')));

      await tx.insert(ticketStatusHistory).values({
        ticketId: row.id,
        branchId: row.branchId,
        fromStatus: 'ISSUED',
        toStatus: params.targetTicketStatus,
        actorType: params.actorType,
        changedByUserId: params.actorUserId ?? null,
        reason: params.reason,
        correlationId: params.correlationId ?? row.bookingReferenceSnapshot,
      });

      updatedIds.push(row.id);
    }

    return updatedIds;
  }

  /**
   * Transitions any unconsumed ISSUED tickets past their branch entry closing window
   * to EXPIRED inside transactions.
   */
  async expirePastShowtimeTickets(batchSize = 200): Promise<number> {
    const db = this.databaseService.getClient();
    const expiredCount = await db.transaction(async (tx) => {
      const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

      const candidates = await tx
        .select({
          ticket: tickets,
          entryOpenMinutesBefore: branchSettings.entryOpenMinutesBefore,
          entryCloseMinutesAfterStart: branchSettings.entryCloseMinutesAfterStart,
        })
        .from(tickets)
        .leftJoin(branchSettings, eq(branchSettings.branchId, tickets.branchId))
        .where(eq(tickets.status, 'ISSUED'))
        .limit(batchSize);

      let expired = 0;
      for (const item of candidates) {
        const bounds = computeEntryWindowBounds({
          showtimeStart: item.ticket.showtimeStartSnapshot,
          showtimeEnd: item.ticket.showtimeEndSnapshot,
          entryOpenMinutesBefore: item.entryOpenMinutesBefore ?? 45,
          entryCloseMinutesAfterStart: item.entryCloseMinutesAfterStart ?? null,
        });

        if (dbNow.getTime() <= bounds.windowCloseAt.getTime()) {
          continue;
        }

        const updated = await tx
          .update(tickets)
          .set({
            status: 'EXPIRED',
            qrCodeCredentialCiphertext: null,
            credentialRevokedAt: dbNow,
            expiredAt: dbNow,
            revocationReason: 'Showtime entry window closed without check-in.',
          })
          .where(and(eq(tickets.id, item.ticket.id), eq(tickets.status, 'ISSUED')))
          .returning({ id: tickets.id });

        if (updated.length > 0) {
          expired += 1;
          await tx.insert(ticketStatusHistory).values({
            ticketId: item.ticket.id,
            branchId: item.ticket.branchId,
            fromStatus: 'ISSUED',
            toStatus: 'EXPIRED',
            actorType: 'SYSTEM',
            reason: 'Showtime entry window closed without check-in.',
            correlationId: item.ticket.bookingReferenceSnapshot,
          });
        }
      }

      return expired;
    });

    if (expiredCount > 0) {
      this.logger.log(`Expired ${expiredCount} past-showtime digital ticket(s).`);
    }

    return expiredCount;
  }
}
