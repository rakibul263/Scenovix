import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  bookings,
  branchEmployees,
  branches,
  branchSettings,
  desc,
  eq,
  ilike,
  or,
  posTerminals,
  showtimes,
  sql,
  ticketCheckins,
  tickets,
  ticketScanLogs,
  ticketStatusHistory,
  userProfiles,
  users,
} from '@scenovix/database';
import {
  type BranchEntryPolicyDto,
  type CustomerTicketDetailDto,
  type CustomerTicketSummaryDto,
  type HoldChannelValue,
  type PaginatedResponse,
  type PosTicketLookupItemDto,
  type PosTicketScanLogDto,
  type PosTicketVerificationResultDto,
  RoleCode,
  type TicketScanResultCode,
  type TicketStatusValue,
  type TicketVerificationMethodValue,
} from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import { BranchAccessService } from '../branch-access/branch-access.service';
import type { DbExecutor } from '../inventory/inventory-initialization.service';
import { EventOutboxProcessor } from '../realtime/event-outbox.processor';
import { RealtimeRoomBuilder } from '../realtime/realtime.constants';
import { RealtimeEventPublisher } from '../realtime/realtime-event-publisher.service';
import type {
  ListTicketScanLogsQueryDto,
  LookupPosTicketsQueryDto,
  UpdateBranchEntryPolicyDto,
  VerifyTicketManualDto,
  VerifyTicketQrDto,
  VoidTicketDto,
} from './dto/tickets.dto';
import { TicketCredentialService } from './ticket-credential.service';
import { computeEntryWindowBounds, evaluateShowtimeEntryWindow } from './ticket-entry-policy';
import { TicketStateMachineService } from './ticket-state-machine.service';

@Injectable()
export class TicketVerificationService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly credentialService: TicketCredentialService,
    private readonly stateMachine: TicketStateMachineService,
    private readonly branchAccessService: BranchAccessService,
    private readonly auditService: AuditService,
    private readonly realtimePublisher: RealtimeEventPublisher,
    private readonly outboxProcessor: EventOutboxProcessor,
  ) {}

  private toCustomerTicketSummary(
    ticket: typeof tickets.$inferSelect,
    channel: HoldChannelValue,
  ): CustomerTicketSummaryDto {
    return {
      id: ticket.id,
      ticketNumber: ticket.ticketNumber,
      bookingId: ticket.bookingId,
      bookingReference: ticket.bookingReferenceSnapshot,
      channel,
      status: ticket.status as TicketStatusValue,
      movieTitle: ticket.movieTitleSnapshot,
      posterUrl: ticket.posterUrlSnapshot,
      branchId: ticket.branchId,
      branchName: ticket.branchNameSnapshot,
      branchTimezone: ticket.branchTimezoneSnapshot,
      cinemaName: ticket.cinemaNameSnapshot,
      screenName: ticket.screenNameSnapshot,
      showtimeId: ticket.showtimeId,
      showtimeStart: ticket.showtimeStartSnapshot.toISOString(),
      showtimeEnd: ticket.showtimeEndSnapshot.toISOString(),
      seatLabel: ticket.seatLabelSnapshot,
      seatCategory: ticket.seatCategorySnapshot,
      issuedAt: ticket.issuedAt.toISOString(),
      checkedInAt: ticket.checkedInAt ? ticket.checkedInAt.toISOString() : null,
    };
  }

  private toCustomerTicketDetail(
    ticket: typeof tickets.$inferSelect,
    channel: HoldChannelValue,
    policy: {
      entryOpenMinutesBefore: number;
      entryCloseMinutesAfterStart: number | null;
      entryInstructions: string | null;
    },
  ): CustomerTicketDetailDto {
    const bounds = computeEntryWindowBounds({
      showtimeStart: ticket.showtimeStartSnapshot,
      showtimeEnd: ticket.showtimeEndSnapshot,
      entryOpenMinutesBefore: policy.entryOpenMinutesBefore,
      entryCloseMinutesAfterStart: policy.entryCloseMinutesAfterStart,
    });

    const qrPayload =
      ticket.status === 'ISSUED'
        ? this.credentialService.buildQrPayloadFromStoredCiphertext(
            ticket.qrCodeCredentialCiphertext,
            ticket.credentialRevokedAt,
          )
        : null;

    return {
      ...this.toCustomerTicketSummary(ticket, channel),
      guestName: ticket.guestNameSnapshot,
      qrPayload,
      entryInstructions: policy.entryInstructions ?? ticket.entryInstructionsSnapshot ?? null,
      entryWindowOpenAt: bounds.windowOpenAt.toISOString(),
      entryWindowCloseAt: bounds.windowCloseAt.toISOString(),
      revocationReason: ticket.revocationReason,
      cancelledAt: ticket.cancelledAt ? ticket.cancelledAt.toISOString() : null,
      refundedAt: ticket.refundedAt ? ticket.refundedAt.toISOString() : null,
      expiredAt: ticket.expiredAt ? ticket.expiredAt.toISOString() : null,
      voidedAt: ticket.voidedAt ? ticket.voidedAt.toISOString() : null,
    };
  }

  async listCustomerTickets(
    userId: string,
    query?: { status?: TicketStatusValue; bookingId?: string },
  ): Promise<CustomerTicketSummaryDto[]> {
    const db = this.databaseService.getClient();
    const conditions = [eq(tickets.customerId, userId)];
    if (query?.status) {
      conditions.push(eq(tickets.status, query.status));
    }
    if (query?.bookingId) {
      conditions.push(eq(tickets.bookingId, query.bookingId));
    }

    const rows = await db
      .select({
        ticket: tickets,
        channel: bookings.channel,
      })
      .from(tickets)
      .innerJoin(bookings, eq(bookings.id, tickets.bookingId))
      .where(and(...conditions))
      .orderBy(desc(tickets.showtimeStartSnapshot), asc(tickets.seatLabelSnapshot));

    return rows.map((row) =>
      this.toCustomerTicketSummary(row.ticket, row.channel as HoldChannelValue),
    );
  }

  async getCustomerTicketsForBooking(
    userId: string,
    bookingId: string,
  ): Promise<{
    bookingId: string;
    bookingReference: string;
    tickets: CustomerTicketDetailDto[];
  }> {
    const db = this.databaseService.getClient();
    const [bookingRow] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!bookingRow) {
      throw new NotFoundException('Booking not found.');
    }

    if (bookingRow.customerId !== userId) {
      throw new ForbiddenException('You are not authorized to access tickets for this booking.');
    }

    const [settingsRow] = await db
      .select({
        entryOpenMinutesBefore: branchSettings.entryOpenMinutesBefore,
        entryCloseMinutesAfterStart: branchSettings.entryCloseMinutesAfterStart,
        entryInstructions: branchSettings.entryInstructions,
      })
      .from(branchSettings)
      .where(eq(branchSettings.branchId, bookingRow.branchId))
      .limit(1);

    const rows = await db
      .select()
      .from(tickets)
      .where(eq(tickets.bookingId, bookingRow.id))
      .orderBy(asc(tickets.seatLabelSnapshot), asc(tickets.createdAt));

    const policy = {
      entryOpenMinutesBefore: settingsRow?.entryOpenMinutesBefore ?? 45,
      entryCloseMinutesAfterStart: settingsRow?.entryCloseMinutesAfterStart ?? null,
      entryInstructions: settingsRow?.entryInstructions ?? null,
    };

    return {
      bookingId: bookingRow.id,
      bookingReference: bookingRow.bookingReference,
      tickets: rows.map((row) =>
        this.toCustomerTicketDetail(row, bookingRow.channel as HoldChannelValue, policy),
      ),
    };
  }

  async getCustomerTicketById(userId: string, ticketId: string): Promise<CustomerTicketDetailDto> {
    const db = this.databaseService.getClient();
    const [row] = await db
      .select({
        ticket: tickets,
        channel: bookings.channel,
        entryOpenMinutesBefore: branchSettings.entryOpenMinutesBefore,
        entryCloseMinutesAfterStart: branchSettings.entryCloseMinutesAfterStart,
        entryInstructions: branchSettings.entryInstructions,
      })
      .from(tickets)
      .innerJoin(bookings, eq(bookings.id, tickets.bookingId))
      .leftJoin(branchSettings, eq(branchSettings.branchId, tickets.branchId))
      .where(eq(tickets.id, ticketId))
      .limit(1);

    if (!row) {
      throw new NotFoundException('Digital ticket not found.');
    }

    if (row.ticket.customerId !== userId) {
      throw new ForbiddenException('You are not authorized to access this digital ticket.');
    }

    return this.toCustomerTicketDetail(row.ticket, row.channel as HoldChannelValue, {
      entryOpenMinutesBefore: row.entryOpenMinutesBefore ?? 45,
      entryCloseMinutesAfterStart: row.entryCloseMinutesAfterStart ?? null,
      entryInstructions: row.entryInstructions ?? null,
    });
  }

  /**
   * Public token inspection endpoint used when a QR code is scanned outside the staff scanner.
   * Never leaks customer PII and never mutates check-in state.
   */
  async publicInspectToken(rawTokenOrUrl: string): Promise<{
    valid: boolean;
    resultCode: TicketScanResultCode;
    message: string;
    ticketStatus: TicketStatusValue | null;
    ticketNumber: string | null;
    bookingReference: string | null;
    movieTitle: string | null;
    branchName: string | null;
    cinemaName: string | null;
    screenName: string | null;
    showtimeStart: string | null;
    branchTimezone: string | null;
    seatLabel: string | null;
    seatCategory: string | null;
    entryWindowOpenAt: string | null;
    entryWindowCloseAt: string | null;
  }> {
    const rawToken = this.credentialService.extractRawToken(rawTokenOrUrl);
    if (!rawToken) {
      return {
        valid: false,
        resultCode: 'INVALID',
        message: 'Ticket verification code format is invalid.',
        ticketStatus: null,
        ticketNumber: null,
        bookingReference: null,
        movieTitle: null,
        branchName: null,
        cinemaName: null,
        screenName: null,
        showtimeStart: null,
        branchTimezone: null,
        seatLabel: null,
        seatCategory: null,
        entryWindowOpenAt: null,
        entryWindowCloseAt: null,
      };
    }

    const computedHash = this.credentialService.hashRawToken(rawToken);
    const db = this.databaseService.getClient();
    const nowRes = await db.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
    const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

    const [row] = await db
      .select({
        ticket: tickets,
        bookingStatus: bookings.status,
        showtimeStatus: showtimes.status,
        entryOpenMinutesBefore: branchSettings.entryOpenMinutesBefore,
        entryCloseMinutesAfterStart: branchSettings.entryCloseMinutesAfterStart,
      })
      .from(tickets)
      .innerJoin(bookings, eq(bookings.id, tickets.bookingId))
      .innerJoin(showtimes, eq(showtimes.id, tickets.showtimeId))
      .leftJoin(branchSettings, eq(branchSettings.branchId, tickets.branchId))
      .where(eq(tickets.qrCodeTokenHash, computedHash))
      .limit(1);

    if (
      !row ||
      !this.credentialService.timingSafeCompareHashes(computedHash, row.ticket.qrCodeTokenHash)
    ) {
      return {
        valid: false,
        resultCode: 'INVALID',
        message: 'This QR code does not match any active Scenovix ticket.',
        ticketStatus: null,
        ticketNumber: null,
        bookingReference: null,
        movieTitle: null,
        branchName: null,
        cinemaName: null,
        screenName: null,
        showtimeStart: null,
        branchTimezone: null,
        seatLabel: null,
        seatCategory: null,
        entryWindowOpenAt: null,
        entryWindowCloseAt: null,
      };
    }

    const t = row.ticket;
    const evaluation = evaluateShowtimeEntryWindow({
      now: dbNow,
      showtimeStart: t.showtimeStartSnapshot,
      showtimeEnd: t.showtimeEndSnapshot,
      entryOpenMinutesBefore: row.entryOpenMinutesBefore ?? 45,
      entryCloseMinutesAfterStart: row.entryCloseMinutesAfterStart ?? null,
    });

    let resultCode: TicketScanResultCode = 'VALID';
    let message = 'Valid unredeemed Scenovix digital ticket. Present to staff at cinema entry.';

    if (t.status === 'CHECKED_IN') {
      resultCode = 'ALREADY_CHECKED_IN';
      message = 'Ticket has already been checked in for cinema entry.';
    } else if (
      t.status === 'CANCELLED' ||
      row.bookingStatus === 'CANCELLED' ||
      row.showtimeStatus === 'CANCELLED'
    ) {
      resultCode = 'CANCELLED';
      message = 'Ticket or showtime has been cancelled.';
    } else if (t.status === 'REFUNDED' || row.bookingStatus === 'REFUNDED') {
      resultCode = 'REFUNDED';
      message = 'Ticket has been refunded and revoked.';
    } else if (t.status === 'VOIDED') {
      resultCode = 'VOIDED';
      message = 'Ticket has been voided by branch management.';
    } else if (t.status === 'EXPIRED') {
      resultCode = 'EXPIRED';
      message = 'Ticket has expired.';
    } else if (!evaluation.eligible) {
      resultCode = evaluation.resultCode;
      message = evaluation.reason ?? 'Outside allowed entry time window.';
    }

    return {
      valid: resultCode === 'VALID',
      resultCode,
      message,
      ticketStatus: t.status as TicketStatusValue,
      ticketNumber: t.ticketNumber,
      bookingReference: t.bookingReferenceSnapshot,
      movieTitle: t.movieTitleSnapshot,
      branchName: t.branchNameSnapshot,
      cinemaName: t.cinemaNameSnapshot,
      screenName: t.screenNameSnapshot,
      showtimeStart: t.showtimeStartSnapshot.toISOString(),
      branchTimezone: t.branchTimezoneSnapshot,
      seatLabel: t.seatLabelSnapshot,
      seatCategory: t.seatCategorySnapshot,
      entryWindowOpenAt: evaluation.windowOpenAt.toISOString(),
      entryWindowCloseAt: evaluation.windowCloseAt.toISOString(),
    };
  }

  private async resolveScannerStationBranch(
    tx: DbExecutor,
    actor: AuthenticatedUserContext,
    requestedBranchId?: string,
    terminalId?: string,
  ): Promise<{ branchId: string; terminalCode: string | null; actorName: string }> {
    let stationBranchId = requestedBranchId ?? null;
    let terminalCode: string | null = null;

    if (terminalId) {
      const [terminal] = await tx
        .select()
        .from(posTerminals)
        .where(eq(posTerminals.id, terminalId))
        .limit(1);

      if (!terminal) {
        throw new NotFoundException('Scanner terminal not found.');
      }
      if (stationBranchId && terminal.branchId !== stationBranchId) {
        throw new ForbiddenException('Selected terminal does not belong to this branch.');
      }
      stationBranchId = terminal.branchId;
      terminalCode = terminal.terminalCode;
    }

    if (!stationBranchId) {
      const [assignment] = await tx
        .select({ branchId: branchEmployees.branchId })
        .from(branchEmployees)
        .where(
          and(eq(branchEmployees.userId, actor.id), eq(branchEmployees.employeeStatus, 'ACTIVE')),
        )
        .orderBy(asc(branchEmployees.assignedAt))
        .limit(1);

      stationBranchId = assignment?.branchId ?? null;
    }

    if (!stationBranchId) {
      throw new BadRequestException('Branch context is required for ticket verification.');
    }

    const hasAccess = await this.branchAccessService.verifyUserBranchAccess(
      actor.id,
      stationBranchId,
      tx,
    );
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to verify tickets for this branch.');
    }

    const [actorRow] = await tx
      .select({
        displayName: userProfiles.displayName,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        email: users.email,
      })
      .from(users)
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
      .where(eq(users.id, actor.id))
      .limit(1);

    const computedName =
      actorRow?.displayName ??
      ([actorRow?.firstName, actorRow?.lastName].filter(Boolean).join(' ').trim() || null) ??
      actorRow?.email ??
      'Branch Staff';

    return {
      branchId: stationBranchId,
      terminalCode,
      actorName: computedName,
    };
  }

  async verifyAndCheckInByQr(
    dto: VerifyTicketQrDto,
    actor: AuthenticatedUserContext,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ): Promise<PosTicketVerificationResultDto> {
    const rawToken = this.credentialService.extractRawToken(dto.qrTokenOrUrl);
    if (!rawToken) {
      return this.recordInvalidFormatScan(
        'QR',
        'Invalid QR ticket token format.',
        actor,
        dto.branchId,
        dto.terminalId,
      );
    }

    const computedHash = this.credentialService.hashRawToken(rawToken);
    return this.executeVerification(
      {
        mode: 'QR',
        computedHash,
        checkInRequested: dto.checkIn ?? true,
        requestedBranchId: dto.branchId,
        terminalId: dto.terminalId,
        deviceReference: dto.deviceReference,
      },
      actor,
      meta,
    );
  }

  async verifyAndCheckInByManual(
    dto: VerifyTicketManualDto,
    actor: AuthenticatedUserContext,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ): Promise<PosTicketVerificationResultDto> {
    if (!dto.ticketId && !dto.ticketNumber) {
      throw new BadRequestException('Either ticketId or ticketNumber is required.');
    }

    return this.executeVerification(
      {
        mode: 'MANUAL',
        manualTicketId: dto.ticketId,
        manualTicketNumber: dto.ticketNumber,
        checkInRequested: dto.checkIn ?? true,
        requestedBranchId: dto.branchId,
        terminalId: dto.terminalId,
        deviceReference: dto.deviceReference,
      },
      actor,
      meta,
    );
  }

  private async recordInvalidFormatScan(
    method: TicketVerificationMethodValue,
    message: string,
    actor: AuthenticatedUserContext,
    branchId?: string,
    terminalId?: string,
  ): Promise<PosTicketVerificationResultDto> {
    const db = this.databaseService.getClient();
    const result = await db.transaction(async (tx) => {
      const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();
      const station = await this.resolveScannerStationBranch(tx, actor, branchId, terminalId);

      await tx.insert(ticketScanLogs).values({
        branchId: station.branchId,
        scannedByUserId: actor.id,
        terminalId: terminalId ?? null,
        verificationMethod: method,
        resultCode: 'INVALID',
        failureReason: message,
        correlationId: randomUUID(),
        scannedAt: dbNow,
      });

      return {
        valid: false,
        resultCode: 'INVALID' as TicketScanResultCode,
        message,
        verificationMethod: method,
        ticketId: null,
        ticketNumber: null,
        bookingReference: null,
        ticketStatus: null,
        movieTitle: null,
        branchId: station.branchId,
        branchName: null,
        cinemaName: null,
        screenName: null,
        showtimeStart: null,
        branchTimezone: null,
        seatLabel: null,
        seatCategory: null,
        checkedInAt: null,
        entryWindowOpenAt: null,
        entryWindowCloseAt: null,
        scannedAt: dbNow.toISOString(),
        scannedByName: station.actorName,
        terminalCode: station.terminalCode,
      };
    });

    return result;
  }

  private async executeVerification(
    params: {
      mode: TicketVerificationMethodValue;
      computedHash?: string;
      manualTicketId?: string;
      manualTicketNumber?: string;
      checkInRequested: boolean;
      requestedBranchId?: string;
      terminalId?: string;
      deviceReference?: string;
    },
    actor: AuthenticatedUserContext,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ): Promise<PosTicketVerificationResultDto> {
    const db = this.databaseService.getClient();
    const correlationId = randomUUID();

    const txOutcome = await db.transaction(async (tx) => {
      const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();
      const station = await this.resolveScannerStationBranch(
        tx,
        actor,
        params.requestedBranchId,
        params.terminalId,
      );

      let ticketRow: typeof tickets.$inferSelect | undefined;
      if (params.mode === 'QR' && params.computedHash) {
        const [found] = await tx
          .select()
          .from(tickets)
          .where(eq(tickets.qrCodeTokenHash, params.computedHash))
          .for('update')
          .limit(1);
        if (
          found &&
          this.credentialService.timingSafeCompareHashes(params.computedHash, found.qrCodeTokenHash)
        ) {
          ticketRow = found;
        }
      } else if (params.manualTicketId) {
        const [found] = await tx
          .select()
          .from(tickets)
          .where(eq(tickets.id, params.manualTicketId))
          .for('update')
          .limit(1);
        ticketRow = found;
      } else if (params.manualTicketNumber) {
        const [found] = await tx
          .select()
          .from(tickets)
          .where(eq(tickets.ticketNumber, params.manualTicketNumber.toUpperCase()))
          .for('update')
          .limit(1);
        ticketRow = found;
      }

      const logScan = async (
        resultCode: TicketScanResultCode,
        failureReason: string | null,
        targetTicket?: typeof tickets.$inferSelect,
      ) => {
        await tx.insert(ticketScanLogs).values({
          ticketId: targetTicket?.id ?? null,
          bookingId: targetTicket?.bookingId ?? null,
          branchId: station.branchId,
          showtimeId: targetTicket?.showtimeId ?? null,
          scannedByUserId: actor.id,
          terminalId: params.terminalId ?? null,
          verificationMethod: params.mode,
          resultCode,
          failureReason,
          correlationId,
          scannedAt: dbNow,
        });
      };

      if (!ticketRow) {
        const reason = 'Ticket not found or credential does not match any active ticket.';
        await logScan('INVALID', reason);
        return {
          response: {
            valid: false,
            resultCode: 'INVALID' as TicketScanResultCode,
            message: reason,
            verificationMethod: params.mode,
            ticketId: null,
            ticketNumber: null,
            bookingReference: null,
            ticketStatus: null,
            movieTitle: null,
            branchId: station.branchId,
            branchName: null,
            cinemaName: null,
            screenName: null,
            showtimeStart: null,
            branchTimezone: null,
            seatLabel: null,
            seatCategory: null,
            checkedInAt: null,
            entryWindowOpenAt: null,
            entryWindowCloseAt: null,
            scannedAt: dbNow.toISOString(),
            scannedByName: station.actorName,
            terminalCode: station.terminalCode,
          },
          checkedInAudit: null as null | {
            ticketId: string;
            ticketNumber: string;
            branchId: string;
          },
        };
      }

      const [settingsRow] = await tx
        .select({
          entryOpenMinutesBefore: branchSettings.entryOpenMinutesBefore,
          entryCloseMinutesAfterStart: branchSettings.entryCloseMinutesAfterStart,
        })
        .from(branchSettings)
        .where(eq(branchSettings.branchId, ticketRow.branchId))
        .limit(1);

      const windowBounds = computeEntryWindowBounds({
        showtimeStart: ticketRow.showtimeStartSnapshot,
        showtimeEnd: ticketRow.showtimeEndSnapshot,
        entryOpenMinutesBefore: settingsRow?.entryOpenMinutesBefore ?? 45,
        entryCloseMinutesAfterStart: settingsRow?.entryCloseMinutesAfterStart ?? null,
      });

      const buildResult = (
        valid: boolean,
        resultCode: TicketScanResultCode,
        message: string,
        statusOverride?: TicketStatusValue,
        checkedInAtOverride?: Date | null,
      ): PosTicketVerificationResultDto => ({
        valid,
        resultCode,
        message,
        verificationMethod: params.mode,
        ticketId: ticketRow.id,
        ticketNumber: ticketRow.ticketNumber,
        bookingReference: ticketRow.bookingReferenceSnapshot,
        ticketStatus: statusOverride ?? (ticketRow.status as TicketStatusValue),
        movieTitle: ticketRow.movieTitleSnapshot,
        branchId: ticketRow.branchId,
        branchName: ticketRow.branchNameSnapshot,
        cinemaName: ticketRow.cinemaNameSnapshot,
        screenName: ticketRow.screenNameSnapshot,
        showtimeStart: ticketRow.showtimeStartSnapshot.toISOString(),
        branchTimezone: ticketRow.branchTimezoneSnapshot,
        seatLabel: ticketRow.seatLabelSnapshot,
        seatCategory: ticketRow.seatCategorySnapshot,
        checkedInAt: (checkedInAtOverride ?? ticketRow.checkedInAt)?.toISOString() ?? null,
        entryWindowOpenAt: windowBounds.windowOpenAt.toISOString(),
        entryWindowCloseAt: windowBounds.windowCloseAt.toISOString(),
        scannedAt: dbNow.toISOString(),
        scannedByName: station.actorName,
        terminalCode: station.terminalCode,
      });

      if (ticketRow.branchId !== station.branchId) {
        const msg = `Wrong branch: ticket belongs to ${ticketRow.branchNameSnapshot}.`;
        await logScan('WRONG_BRANCH', msg, ticketRow);
        return {
          response: buildResult(false, 'WRONG_BRANCH', msg),
          checkedInAudit: null,
        };
      }

      if (ticketRow.status === 'CHECKED_IN') {
        const msg = 'Ticket has already been checked in and cannot be reused.';
        await logScan('ALREADY_CHECKED_IN', msg, ticketRow);
        return {
          response: buildResult(false, 'ALREADY_CHECKED_IN', msg),
          checkedInAudit: null,
        };
      }

      if (ticketRow.status === 'CANCELLED') {
        const msg = 'Ticket was cancelled and is not valid for entry.';
        await logScan('CANCELLED', msg, ticketRow);
        return { response: buildResult(false, 'CANCELLED', msg), checkedInAudit: null };
      }

      if (ticketRow.status === 'REFUNDED') {
        const msg = 'Ticket was refunded and is no longer valid.';
        await logScan('REFUNDED', msg, ticketRow);
        return { response: buildResult(false, 'REFUNDED', msg), checkedInAudit: null };
      }

      if (ticketRow.status === 'VOIDED') {
        const msg = 'Ticket was voided by staff and cannot be used for entry.';
        await logScan('VOIDED', msg, ticketRow);
        return { response: buildResult(false, 'VOIDED', msg), checkedInAudit: null };
      }

      if (ticketRow.status === 'EXPIRED') {
        const msg = 'Ticket has expired and is no longer valid.';
        await logScan('EXPIRED', msg, ticketRow);
        return { response: buildResult(false, 'EXPIRED', msg), checkedInAudit: null };
      }

      const [parentRow] = await tx
        .select({
          bookingStatus: bookings.status,
          showtimeStatus: showtimes.status,
        })
        .from(bookings)
        .innerJoin(showtimes, eq(showtimes.id, bookings.showtimeId))
        .where(eq(bookings.id, ticketRow.bookingId))
        .limit(1);

      if (parentRow?.bookingStatus === 'CANCELLED' || parentRow?.showtimeStatus === 'CANCELLED') {
        const msg = 'Showtime or booking was cancelled.';
        await logScan('CANCELLED', msg, ticketRow);
        return {
          response: buildResult(false, 'CANCELLED', msg, 'CANCELLED'),
          checkedInAudit: null,
        };
      }

      if (parentRow?.bookingStatus === 'REFUNDED') {
        const msg = 'Booking was refunded.';
        await logScan('REFUNDED', msg, ticketRow);
        return {
          response: buildResult(false, 'REFUNDED', msg, 'REFUNDED'),
          checkedInAudit: null,
        };
      }

      if (
        !parentRow ||
        (parentRow.bookingStatus !== 'CONFIRMED' &&
          parentRow.bookingStatus !== 'PARTIALLY_REFUNDED')
      ) {
        const msg = `Ticket booking is in ${parentRow?.bookingStatus ?? 'INVALID'} state.`;
        await logScan('INVALID', msg, ticketRow);
        return { response: buildResult(false, 'INVALID', msg), checkedInAudit: null };
      }

      const evaluation = evaluateShowtimeEntryWindow({
        now: dbNow,
        showtimeStart: ticketRow.showtimeStartSnapshot,
        showtimeEnd: ticketRow.showtimeEndSnapshot,
        entryOpenMinutesBefore: settingsRow?.entryOpenMinutesBefore ?? 45,
        entryCloseMinutesAfterStart: settingsRow?.entryCloseMinutesAfterStart ?? null,
      });

      if (!evaluation.eligible) {
        if (evaluation.resultCode === 'SHOWTIME_CLOSED') {
          await tx
            .update(tickets)
            .set({
              status: 'EXPIRED',
              qrCodeCredentialCiphertext: null,
              credentialRevokedAt: dbNow,
              expiredAt: dbNow,
              revocationReason: evaluation.reason,
            })
            .where(and(eq(tickets.id, ticketRow.id), eq(tickets.status, 'ISSUED')));

          await tx.insert(ticketStatusHistory).values({
            ticketId: ticketRow.id,
            branchId: ticketRow.branchId,
            fromStatus: 'ISSUED',
            toStatus: 'EXPIRED',
            actorType: 'SYSTEM',
            reason: evaluation.reason ?? 'Entry window closed.',
            correlationId,
          });
        }

        await logScan(evaluation.resultCode, evaluation.reason, ticketRow);
        return {
          response: buildResult(
            false,
            evaluation.resultCode,
            evaluation.reason ?? 'Outside entry window.',
            evaluation.resultCode === 'SHOWTIME_CLOSED' ? 'EXPIRED' : undefined,
          ),
          checkedInAudit: null,
        };
      }

      if (!params.checkInRequested) {
        const msg = 'Ticket is valid and ready for entry check-in.';
        await logScan('VALID', 'Verified only (checkIn=false)', ticketRow);
        return {
          response: buildResult(true, 'VALID', msg),
          checkedInAudit: null,
        };
      }

      // Authoritative atomic conditional check-in
      const checkedRows = await tx
        .update(tickets)
        .set({
          status: 'CHECKED_IN',
          checkedInAt: dbNow,
          checkedInByUserId: actor.id,
          checkedInTerminalId: params.terminalId ?? null,
        })
        .where(
          and(
            eq(tickets.id, ticketRow.id),
            eq(tickets.branchId, station.branchId),
            eq(tickets.status, 'ISSUED'),
          ),
        )
        .returning();

      if (checkedRows.length === 0) {
        const msg = 'Ticket has already been checked in.';
        await logScan('ALREADY_CHECKED_IN', msg, ticketRow);
        return {
          response: buildResult(false, 'ALREADY_CHECKED_IN', msg, 'CHECKED_IN'),
          checkedInAudit: null,
        };
      }

      await tx.insert(ticketCheckins).values({
        ticketId: ticketRow.id,
        branchId: ticketRow.branchId,
        scannedBy: actor.id,
        terminalId: params.terminalId ?? null,
        verificationMethod: params.mode,
        scannedAt: dbNow,
        deviceReference: params.deviceReference ?? null,
        correlationId,
      });

      await tx.insert(ticketStatusHistory).values({
        ticketId: ticketRow.id,
        branchId: ticketRow.branchId,
        fromStatus: 'ISSUED',
        toStatus: 'CHECKED_IN',
        actorType: 'EMPLOYEE',
        changedByUserId: actor.id,
        reason: `Checked in via ${params.mode} verification.`,
        correlationId,
      });

      await logScan('VALID', null, ticketRow);

      await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
        eventType: 'ticket.checked_in',
        aggregateType: 'TICKET',
        aggregateId: ticketRow.id,
        branchId: ticketRow.branchId,
        showtimeId: ticketRow.showtimeId,
        correlationId,
        idempotencyKey: `ticket.checked_in:${ticketRow.id}`,
        targetRooms: [
          RealtimeRoomBuilder.branch(ticketRow.branchId),
          RealtimeRoomBuilder.booking(ticketRow.bookingId),
          RealtimeRoomBuilder.adminGlobal(),
          ...(ticketRow.customerId ? [RealtimeRoomBuilder.user(ticketRow.customerId)] : []),
        ],
        // Security: never emit raw QR tokens or private customer PII
        payload: {
          ticketId: ticketRow.id,
          ticketNumber: ticketRow.ticketNumber,
          bookingId: ticketRow.bookingId,
          bookingReference: ticketRow.bookingReferenceSnapshot,
          branchId: ticketRow.branchId,
          showtimeId: ticketRow.showtimeId,
          seatLabel: ticketRow.seatLabelSnapshot,
          checkedInAt: dbNow.toISOString(),
          verificationMethod: params.mode,
          terminalCode: station.terminalCode,
        },
      });

      return {
        response: buildResult(
          true,
          'VALID',
          `Entry approved for seat ${ticketRow.seatLabelSnapshot}.`,
          'CHECKED_IN',
          dbNow,
        ),
        checkedInAudit: {
          ticketId: ticketRow.id,
          ticketNumber: ticketRow.ticketNumber,
          branchId: ticketRow.branchId,
        },
      };
    });

    if (txOutcome.checkedInAudit) {
      this.outboxProcessor.scheduleImmediateFlush();

      await this.auditService.record({
        actorUserId: actor.id,
        branchId: txOutcome.checkedInAudit.branchId,
        action: 'TICKET_CHECKED_IN',
        resourceType: 'TICKET',
        resourceId: txOutcome.checkedInAudit.ticketId,
        afterState: {
          ticketNumber: txOutcome.checkedInAudit.ticketNumber,
          verificationMethod: params.mode,
          status: 'CHECKED_IN',
        },
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
      });
    } else if (!txOutcome.response.valid && txOutcome.response.branchId) {
      this.realtimePublisher.publishImmediate({
        eventType: 'ticket.scan.rejected',
        aggregateType: 'TICKET',
        aggregateId: txOutcome.response.ticketId ?? correlationId,
        branchId: txOutcome.response.branchId,
        correlationId,
        targetRooms: [RealtimeRoomBuilder.branch(txOutcome.response.branchId)],
        payload: {
          resultCode: txOutcome.response.resultCode,
          ticketNumber: txOutcome.response.ticketNumber,
          seatLabel: txOutcome.response.seatLabel,
          verificationMethod: params.mode,
          scannedAt: txOutcome.response.scannedAt,
        },
      });
    }

    return txOutcome.response;
  }

  async lookupBranchTickets(
    query: LookupPosTicketsQueryDto,
    actor: AuthenticatedUserContext,
  ): Promise<PosTicketLookupItemDto[]> {
    const db = this.databaseService.getClient();
    const station = await this.resolveScannerStationBranch(db, actor, query.branchId);
    const term = `%${query.query.trim()}%`;

    const rows = await db
      .select({
        ticket: tickets,
        channel: bookings.channel,
      })
      .from(tickets)
      .innerJoin(bookings, eq(bookings.id, tickets.bookingId))
      .where(
        and(
          eq(tickets.branchId, station.branchId),
          or(
            ilike(tickets.ticketNumber, term),
            ilike(tickets.bookingReferenceSnapshot, term),
            ilike(tickets.guestNameSnapshot, term),
            ilike(tickets.seatLabelSnapshot, term),
          ),
        ),
      )
      .orderBy(desc(tickets.showtimeStartSnapshot), asc(tickets.seatLabelSnapshot))
      .limit(30);

    return rows.map((row) => ({
      id: row.ticket.id,
      ticketNumber: row.ticket.ticketNumber,
      bookingId: row.ticket.bookingId,
      bookingReference: row.ticket.bookingReferenceSnapshot,
      channel: row.channel as HoldChannelValue,
      status: row.ticket.status as TicketStatusValue,
      movieTitle: row.ticket.movieTitleSnapshot,
      cinemaName: row.ticket.cinemaNameSnapshot,
      screenName: row.ticket.screenNameSnapshot,
      showtimeId: row.ticket.showtimeId,
      showtimeStart: row.ticket.showtimeStartSnapshot.toISOString(),
      showtimeEnd: row.ticket.showtimeEndSnapshot.toISOString(),
      branchTimezone: row.ticket.branchTimezoneSnapshot,
      seatLabel: row.ticket.seatLabelSnapshot,
      seatCategory: row.ticket.seatCategorySnapshot,
      issuedAt: row.ticket.issuedAt.toISOString(),
      checkedInAt: row.ticket.checkedInAt ? row.ticket.checkedInAt.toISOString() : null,
    }));
  }

  async listBranchScanLogs(
    query: ListTicketScanLogsQueryDto,
    actor: AuthenticatedUserContext,
  ): Promise<PaginatedResponse<PosTicketScanLogDto>> {
    const db = this.databaseService.getClient();
    const station = await this.resolveScannerStationBranch(db, actor, query.branchId);
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(50, Math.max(1, query.limit ?? 25));
    const offset = (page - 1) * limit;

    const conditions = [eq(ticketScanLogs.branchId, station.branchId)];
    if (query.resultCode) {
      conditions.push(eq(ticketScanLogs.resultCode, query.resultCode as TicketScanResultCode));
    }

    const [countRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(ticketScanLogs)
      .where(and(...conditions));

    const rows = await db
      .select({
        log: ticketScanLogs,
        ticketNumber: tickets.ticketNumber,
        bookingReference: tickets.bookingReferenceSnapshot,
        movieTitle: tickets.movieTitleSnapshot,
        seatLabel: tickets.seatLabelSnapshot,
        displayName: userProfiles.displayName,
        firstName: userProfiles.firstName,
        lastName: userProfiles.lastName,
        email: users.email,
        terminalCode: posTerminals.terminalCode,
      })
      .from(ticketScanLogs)
      .leftJoin(tickets, eq(tickets.id, ticketScanLogs.ticketId))
      .leftJoin(users, eq(users.id, ticketScanLogs.scannedByUserId))
      .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
      .leftJoin(posTerminals, eq(posTerminals.id, ticketScanLogs.terminalId))
      .where(and(...conditions))
      .orderBy(desc(ticketScanLogs.scannedAt))
      .limit(limit)
      .offset(offset);

    const totalItems = countRow?.count ?? 0;
    return {
      items: rows.map((row) => ({
        id: row.log.id,
        ticketId: row.log.ticketId,
        ticketNumber: row.ticketNumber,
        bookingReference: row.bookingReference,
        branchId: row.log.branchId,
        showtimeId: row.log.showtimeId,
        movieTitle: row.movieTitle,
        seatLabel: row.seatLabel,
        verificationMethod: row.log.verificationMethod as TicketVerificationMethodValue,
        resultCode: row.log.resultCode as TicketScanResultCode,
        failureReason: row.log.failureReason,
        scannedByUserId: row.log.scannedByUserId,
        scannedByName:
          row.displayName ??
          ([row.firstName, row.lastName].filter(Boolean).join(' ').trim() || row.email || null),
        terminalCode: row.terminalCode,
        correlationId: row.log.correlationId,
        scannedAt: row.log.scannedAt.toISOString(),
      })),
      meta: {
        page,
        limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / limit)),
      },
    };
  }

  async voidTicket(
    ticketId: string,
    dto: VoidTicketDto,
    actor: AuthenticatedUserContext,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ): Promise<{ id: string; ticketNumber: string; status: TicketStatusValue }> {
    const db = this.databaseService.getClient();
    const voided = await db.transaction(async (tx) => {
      const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

      const [ticketRow] = await tx
        .select()
        .from(tickets)
        .where(eq(tickets.id, ticketId))
        .for('update')
        .limit(1);

      if (!ticketRow) {
        throw new NotFoundException('Ticket not found.');
      }

      const hasAccess = await this.branchAccessService.verifyUserBranchAccess(
        actor.id,
        ticketRow.branchId,
        tx,
      );
      if (!hasAccess) {
        throw new ForbiddenException('You do not have access to void tickets for this branch.');
      }

      this.stateMachine.assertCanTransition(
        ticketRow.status as TicketStatusValue,
        'VOIDED',
        ticketRow.ticketNumber,
      );

      const [updated] = await tx
        .update(tickets)
        .set({
          status: 'VOIDED',
          qrCodeCredentialCiphertext: null,
          credentialRevokedAt: dbNow,
          voidedAt: dbNow,
          revocationReason: dto.reason,
        })
        .where(and(eq(tickets.id, ticketRow.id), eq(tickets.status, 'ISSUED')))
        .returning();

      if (!updated) {
        throw new ConflictException('Ticket state changed concurrently and could not be voided.');
      }

      await tx.insert(ticketStatusHistory).values({
        ticketId: updated.id,
        branchId: updated.branchId,
        fromStatus: 'ISSUED',
        toStatus: 'VOIDED',
        actorType: actor.roles.includes(RoleCode.SuperAdmin) ? 'ADMIN' : 'EMPLOYEE',
        changedByUserId: actor.id,
        reason: dto.reason,
        correlationId: updated.bookingReferenceSnapshot,
      });

      await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
        eventType: 'ticket.cancelled',
        aggregateType: 'TICKET',
        aggregateId: updated.id,
        branchId: updated.branchId,
        showtimeId: updated.showtimeId,
        correlationId: updated.bookingReferenceSnapshot,
        idempotencyKey: `ticket.voided:${updated.id}`,
        targetRooms: [
          RealtimeRoomBuilder.branch(updated.branchId),
          RealtimeRoomBuilder.booking(updated.bookingId),
          ...(updated.customerId ? [RealtimeRoomBuilder.user(updated.customerId)] : []),
        ],
        payload: {
          ticketId: updated.id,
          ticketNumber: updated.ticketNumber,
          bookingId: updated.bookingId,
          bookingReference: updated.bookingReferenceSnapshot,
          status: 'VOIDED',
          reason: dto.reason,
        },
      });

      return updated;
    });

    this.outboxProcessor.scheduleImmediateFlush();

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: voided.branchId,
      action: 'TICKET_VOIDED',
      resourceType: 'TICKET',
      resourceId: voided.id,
      afterState: {
        ticketNumber: voided.ticketNumber,
        status: voided.status,
        reason: dto.reason,
      },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return {
      id: voided.id,
      ticketNumber: voided.ticketNumber,
      status: voided.status as TicketStatusValue,
    };
  }

  async getBranchEntryPolicy(
    branchId: string,
    actor: AuthenticatedUserContext,
  ): Promise<BranchEntryPolicyDto> {
    const hasAccess = await this.branchAccessService.verifyUserBranchAccess(actor.id, branchId);
    if (!hasAccess) {
      throw new ForbiddenException('You do not have access to this branch entry policy.');
    }

    const db = this.databaseService.getClient();
    const [settingsRow] = await db
      .select()
      .from(branchSettings)
      .where(eq(branchSettings.branchId, branchId))
      .limit(1);

    return {
      branchId,
      entryOpenMinutesBefore: settingsRow?.entryOpenMinutesBefore ?? 45,
      entryCloseMinutesAfterStart: settingsRow?.entryCloseMinutesAfterStart ?? null,
      entryInstructions: settingsRow?.entryInstructions ?? null,
    };
  }

  async updateBranchEntryPolicy(
    branchId: string,
    dto: UpdateBranchEntryPolicyDto,
    actor: AuthenticatedUserContext,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ): Promise<BranchEntryPolicyDto> {
    const db = this.databaseService.getClient();
    const updated = await db.transaction(async (tx) => {
      const hasAccess = await this.branchAccessService.verifyUserBranchAccess(
        actor.id,
        branchId,
        tx,
      );
      if (!hasAccess) {
        throw new ForbiddenException('You do not have access to update this branch policy.');
      }

      const [branchRow] = await tx
        .select({ id: branches.id })
        .from(branches)
        .where(eq(branches.id, branchId))
        .limit(1);
      if (!branchRow) {
        throw new NotFoundException('Branch not found.');
      }

      const [existing] = await tx
        .select()
        .from(branchSettings)
        .where(eq(branchSettings.branchId, branchId))
        .for('update')
        .limit(1);

      if (existing) {
        const [row] = await tx
          .update(branchSettings)
          .set({
            entryOpenMinutesBefore: dto.entryOpenMinutesBefore,
            entryCloseMinutesAfterStart:
              dto.entryCloseMinutesAfterStart !== undefined
                ? dto.entryCloseMinutesAfterStart
                : existing.entryCloseMinutesAfterStart,
            entryInstructions:
              dto.entryInstructions !== undefined
                ? dto.entryInstructions
                : existing.entryInstructions,
          })
          .where(eq(branchSettings.branchId, branchId))
          .returning();
        return row!;
      }

      const [inserted] = await tx
        .insert(branchSettings)
        .values({
          branchId,
          entryOpenMinutesBefore: dto.entryOpenMinutesBefore,
          entryCloseMinutesAfterStart: dto.entryCloseMinutesAfterStart ?? null,
          entryInstructions: dto.entryInstructions ?? null,
        })
        .returning();

      return inserted!;
    });

    await this.auditService.record({
      actorUserId: actor.id,
      branchId,
      action: 'BRANCH_ENTRY_POLICY_UPDATED',
      resourceType: 'BRANCH_SETTINGS',
      resourceId: branchId,
      afterState: {
        entryOpenMinutesBefore: updated.entryOpenMinutesBefore,
        entryCloseMinutesAfterStart: updated.entryCloseMinutesAfterStart,
        entryInstructions: updated.entryInstructions,
      },
      ipAddress: meta?.ipAddress ?? null,
      userAgent: meta?.userAgent ?? null,
    });

    return {
      branchId,
      entryOpenMinutesBefore: updated.entryOpenMinutesBefore,
      entryCloseMinutesAfterStart: updated.entryCloseMinutesAfterStart,
      entryInstructions: updated.entryInstructions,
    };
  }
}
