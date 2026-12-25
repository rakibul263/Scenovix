import { randomBytes, randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  and,
  asc,
  bookings,
  bookingSeats,
  bookingStatusHistory,
  cashierShifts,
  desc,
  eq,
  inArray,
  inventoryIdempotencyKeys,
  lte,
  payments,
  paymentTransactions,
  paymentWebhookEvents,
  refunds,
  showtimes,
  showtimeSeats,
  sql,
} from '@scenovix/database';
import {
  addMinorUnits,
  BookingErrorCode,
  type BookingStatusValue,
  type CancellationPolicySnapshotDto,
  type CheckoutOptionsDto,
  decimalAmountsEqual,
  formatMinorUnitsToDecimal,
  parseDecimalToMinorUnits,
  type PaymentInitiationResultDto,
  type PaymentMethodValue,
  type PaymentStatusValue,
  type PaymentVerificationResultDto,
  RoleCode,
  subtractMinorUnits,
} from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import type { AppConfiguration } from '../../config/app.config';
import type { PaymentConfiguration } from '../../config/payment.config';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import { BookingNotificationService } from '../bookings/booking-notification.service';
import { BookingStateMachineService } from '../bookings/booking-state-machine.service';
import { BookingsService } from '../bookings/bookings.service';
import {
  computeCanonicalRequestHash,
  InventoryIdempotencyService,
} from '../inventory/inventory-idempotency.service';
import type { DbTransaction } from '../inventory/inventory-initialization.service';
import { type PostCommitSeatChange, SeatRealtimeService } from '../inventory/seat-realtime.service';
import { PaymentProviderRegistryService } from '../payment-providers/payment-provider-registry.service';
import { EventOutboxProcessor } from '../realtime/event-outbox.processor';
import { RealtimeRoomBuilder } from '../realtime/realtime.constants';
import { RealtimeEventPublisher } from '../realtime/realtime-event-publisher.service';
import {
  type IssueTicketsWithinTxResult,
  TicketIssuanceService,
} from '../tickets/ticket-issuance.service';
import { TicketNotificationService } from '../tickets/ticket-notification.service';
import type {
  InitiatePaymentDto,
  RequestRefundDto,
  VerifyPaymentReturnDto,
} from './dto/payments.dto';
import { PaymentStateMachineService } from './payment-state-machine.service';

function generateTxnReference(prefix: string): string {
  const token = randomBytes(6).toString('hex').toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${token}`;
}

function getPgConstraint(error: unknown): { code?: string; constraint?: string } {
  if (!error || typeof error !== 'object') {
    return {};
  }
  const err = error as {
    code?: string;
    constraint?: string;
    cause?: { code?: string; constraint?: string };
  };
  return {
    code: err.code ?? err.cause?.code,
    constraint: err.constraint ?? err.cause?.constraint,
  };
}

@Injectable()
export class PaymentService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly configService: ConfigService,
    private readonly paymentStateMachine: PaymentStateMachineService,
    private readonly bookingStateMachine: BookingStateMachineService,
    private readonly bookingsService: BookingsService,
    private readonly bookingNotificationService: BookingNotificationService,
    private readonly idempotencyService: InventoryIdempotencyService,
    private readonly seatRealtimeService: SeatRealtimeService,
    private readonly providerRegistry: PaymentProviderRegistryService,
    private readonly ticketIssuanceService: TicketIssuanceService,
    private readonly ticketNotificationService: TicketNotificationService,
    private readonly realtimePublisher: RealtimeEventPublisher,
    private readonly outboxProcessor: EventOutboxProcessor,
    private readonly auditService: AuditService,
  ) {}

  getCheckoutOptions(): CheckoutOptionsDto {
    return this.providerRegistry.getCheckoutOptions();
  }

  async initiatePayment(
    bookingId: string,
    dto: InitiatePaymentDto,
    actor: AuthenticatedUserContext,
    headerIdempotencyKey: string | undefined,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
    posContext?: {
      cashierShiftId: string;
      terminalId: string;
      collectedByEmployeeId: string;
    },
  ): Promise<PaymentInitiationResultDto> {
    const db = this.databaseService.getClient();
    const idempotencyKey =
      headerIdempotencyKey?.trim() || dto.idempotencyKey?.trim() || randomUUID();

    // Pre-check if idempotency key already completed so we don't call an external gateway twice
    const existingPrepared = await db.transaction(async (tx) => {
      const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

      const [bookingRow] = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.id, bookingId))
        .for('update')
        .limit(1);

      if (!bookingRow) {
        throw new NotFoundException({
          error: BookingErrorCode.BookingNotFound,
          message: 'Booking was not found.',
        });
      }

      const isAuthorizedPosActor =
        Boolean(posContext) &&
        bookingRow.channel === 'POS' &&
        bookingRow.soldByEmployeeId === actor.id;

      if (!isAuthorizedPosActor && bookingRow.customerId !== actor.id) {
        throw new ForbiddenException({
          error: BookingErrorCode.BookingNotOwned,
          message: 'You are not authorized to initiate payment for this booking.',
        });
      }

      // Check existing scoped idempotency record
      const idemCheck = await this.checkPaymentInitIdempotency(
        tx,
        actor.id,
        `${bookingId}:${dto.paymentMethod}`,
        idempotencyKey,
        dbNow,
      );
      if (idemCheck) {
        return { replayedResult: idemCheck, paymentRow: null, bookingRow, dbNow };
      }

      if (bookingRow.status === 'CONFIRMED') {
        throw new ConflictException({
          error: BookingErrorCode.InvalidBookingTransition,
          message: 'This booking has already been confirmed and paid.',
        });
      }

      if (bookingRow.status === 'EXPIRED' || bookingRow.status === 'CANCELLED') {
        throw new ConflictException({
          error: BookingErrorCode.InvalidBookingTransition,
          message: `Cannot initiate payment for a ${bookingRow.status.toLowerCase()} booking.`,
        });
      }

      if (bookingRow.expiresAt && bookingRow.expiresAt <= dbNow) {
        throw new ConflictException({
          error: BookingErrorCode.HoldExpired,
          message: 'This pending booking checkout window has expired. Please select seats again.',
        });
      }

      const amountMinor = parseDecimalToMinorUnits(bookingRow.totalAmount);
      if (amountMinor <= 0n) {
        return {
          replayedResult: null,
          zeroTotalConfirm: true,
          paymentRow: null,
          bookingRow,
          dbNow,
        };
      }

      const adapter = this.providerRegistry.getActiveConfiguredAdapterOrThrow();
      const supported = adapter.getSupportedMethods();
      if (!supported.some((m) => m.method === dto.paymentMethod)) {
        throw new BadRequestException({
          error: BookingErrorCode.PaymentMethodUnsupported,
          message: `Payment method ${dto.paymentMethod} is not enabled for ${adapter.displayName}.`,
        });
      }

      // Prevent uncontrolled concurrent initiation while an identical recent attempt is open
      const [paidPayment] = await tx
        .select()
        .from(payments)
        .where(and(eq(payments.bookingId, bookingRow.id), eq(payments.status, 'PAID')))
        .limit(1);

      if (paidPayment) {
        throw new ConflictException({
          error: BookingErrorCode.InvalidPaymentTransition,
          message: 'A verified paid transaction already exists for this booking.',
        });
      }

      const txnRef = generateTxnReference('SCXTX');
      const [createdPayment] = await tx
        .insert(payments)
        .values({
          bookingId: bookingRow.id,
          cashierShiftId: posContext?.cashierShiftId ?? null,
          terminalId: posContext?.terminalId ?? null,
          collectedByEmployeeId: posContext?.collectedByEmployeeId ?? null,
          provider: adapter.providerCode,
          paymentMethod: dto.paymentMethod,
          status: 'PENDING',
          amount: bookingRow.totalAmount,
          currency: bookingRow.currency,
          providerReference: txnRef,
          idempotencyKey: `init:${actor.id}:${bookingRow.id}:${idempotencyKey}`,
          expiresAt: bookingRow.expiresAt,
        })
        .returning();

      return {
        replayedResult: null,
        zeroTotalConfirm: false,
        paymentRow: createdPayment!,
        bookingRow,
        dbNow,
      };
    });

    if (existingPrepared.replayedResult) {
      return existingPrepared.replayedResult;
    }

    if (existingPrepared.zeroTotalConfirm) {
      return this.confirmZeroAmountBooking(existingPrepared.bookingRow, actor, meta);
    }

    const paymentRow = existingPrepared.paymentRow!;
    const bookingRow = existingPrepared.bookingRow;
    const adapter = this.providerRegistry.getActiveConfiguredAdapterOrThrow();
    const appCfg = this.configService.getOrThrow<AppConfiguration>('app');
    const payCfg = this.configService.getOrThrow<PaymentConfiguration>('payment');
    const apiBase = `${appCfg.apiUrl.replace(/\/+$/, '')}/${appCfg.apiPrefix}`;
    const frontendBase = payCfg.frontendAppUrl;

    try {
      const initResult = await adapter.initiatePayment({
        paymentId: paymentRow.id,
        bookingId: bookingRow.id,
        bookingReference: bookingRow.bookingReference,
        transactionReference: paymentRow.providerReference!,
        amount: paymentRow.amount,
        currency: paymentRow.currency,
        paymentMethod: paymentRow.paymentMethod as PaymentMethodValue,
        customerName: bookingRow.customerNameSnapshot ?? 'Scenovix Customer',
        customerEmail: bookingRow.customerEmailSnapshot ?? 'guest@scenovix.local',
        customerPhone: bookingRow.customerPhoneSnapshot ?? '01700000000',
        movieTitle: bookingRow.movieTitleSnapshot ?? 'Scenovix Screening',
        branchName: bookingRow.branchNameSnapshot ?? 'Scenovix Cinema',
        successUrl: `${apiBase}/payments/return/${adapter.providerCode}?bookingId=${bookingRow.id}&paymentId=${paymentRow.id}&outcome=success`,
        failUrl: `${apiBase}/payments/return/${adapter.providerCode}?bookingId=${bookingRow.id}&paymentId=${paymentRow.id}&outcome=failed`,
        cancelUrl: `${apiBase}/payments/cancel/${adapter.providerCode}?bookingId=${bookingRow.id}&paymentId=${paymentRow.id}`,
        ipnUrl: `${apiBase}/payments/webhooks/${adapter.providerCode}`,
        expiresAt: bookingRow.expiresAt,
      });

      const responseDto: PaymentInitiationResultDto = {
        bookingId: bookingRow.id,
        bookingReference: bookingRow.bookingReference,
        paymentId: paymentRow.id,
        provider: initResult.provider,
        paymentMethod: paymentRow.paymentMethod as PaymentMethodValue,
        status: 'PROCESSING',
        amount: paymentRow.amount,
        currency: paymentRow.currency,
        providerReference: initResult.providerReference,
        redirectUrl:
          initResult.redirectUrl || `${frontendBase}/payment/pending?bookingId=${bookingRow.id}`,
        isSandbox: adapter.isSandbox,
        expiresAt: paymentRow.expiresAt ? paymentRow.expiresAt.toISOString() : null,
      };

      await db.transaction(async (tx) => {
        const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
        const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

        await tx
          .update(payments)
          .set({
            status: 'PROCESSING',
            providerReference: initResult.providerReference,
            gatewaySessionKey: initResult.gatewaySessionKey,
            gatewayUrl: initResult.redirectUrl,
            verificationMetadata: initResult.rawMetadata,
          })
          .where(eq(payments.id, paymentRow.id));

        await tx
          .update(bookings)
          .set({ paymentStatusSnapshot: 'PROCESSING' })
          .where(eq(bookings.id, bookingRow.id));

        await tx.insert(paymentTransactions).values({
          paymentId: paymentRow.id,
          transactionReference: initResult.providerReference,
          transactionType: 'AUTHORIZATION',
          status: 'PROCESSING',
          amount: paymentRow.amount,
          currency: paymentRow.currency,
          providerResponseReference: initResult.gatewaySessionKey,
          metadata: initResult.rawMetadata,
        });

        await this.idempotencyService.runWithinTransaction(tx, {
          actorUserId: actor.id,
          operation: 'PAYMENT_INITIATE',
          idempotencyKey,
          payload: `${bookingId}:${dto.paymentMethod}`,
          dbNow,
          execute: async () => ({
            statusCode: 201,
            result: responseDto,
          }),
        });

        await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
          eventType: 'payment.pending',
          aggregateType: 'PAYMENT',
          aggregateId: paymentRow.id,
          branchId: bookingRow.branchId,
          showtimeId: bookingRow.showtimeId,
          correlationId: bookingRow.bookingReference,
          idempotencyKey: `payment.pending:${paymentRow.id}`,
          targetRooms: [
            RealtimeRoomBuilder.booking(bookingRow.id),
            ...(bookingRow.customerId ? [RealtimeRoomBuilder.user(bookingRow.customerId)] : []),
          ],
          payload: {
            paymentId: paymentRow.id,
            bookingId: bookingRow.id,
            bookingReference: bookingRow.bookingReference,
            status: 'PROCESSING',
            paymentMethod: paymentRow.paymentMethod,
            amount: paymentRow.amount,
            currency: paymentRow.currency,
          },
        });
      });

      this.outboxProcessor.scheduleImmediateFlush();

      await this.auditService.record({
        actorUserId: actor.id,
        branchId: bookingRow.branchId,
        action: 'PAYMENT_INITIATED',
        resourceType: 'payment',
        resourceId: paymentRow.id,
        afterState: {
          bookingId: bookingRow.id,
          bookingReference: bookingRow.bookingReference,
          provider: initResult.provider,
          paymentMethod: paymentRow.paymentMethod,
          amount: paymentRow.amount,
          currency: paymentRow.currency,
          providerReference: initResult.providerReference,
        },
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });

      await this.bookingNotificationService.notifyPostCommit({
        userId: actor.id,
        type: 'PAYMENT_INITIATED',
        title: `Payment initiated for ${bookingRow.bookingReference}`,
        bookingId: bookingRow.id,
        bookingReference: bookingRow.bookingReference,
        payload: {
          provider: initResult.provider,
          amount: paymentRow.amount,
          currency: paymentRow.currency,
        },
      });

      return responseDto;
    } catch (error) {
      await db.transaction(async (tx) => {
        await tx
          .update(payments)
          .set({
            status: 'FAILED',
            failureReason: error instanceof Error ? error.message : 'Payment initiation error.',
          })
          .where(eq(payments.id, paymentRow.id));

        await tx.insert(paymentTransactions).values({
          paymentId: paymentRow.id,
          transactionReference: generateTxnReference('SCXERR'),
          transactionType: 'AUTHORIZATION',
          status: 'FAILED',
          amount: paymentRow.amount,
          currency: paymentRow.currency,
          metadata: {
            error: error instanceof Error ? error.message : 'Initiation error',
          },
        });
      });

      await this.auditService.record({
        actorUserId: actor.id,
        branchId: bookingRow.branchId,
        action: 'PAYMENT_INITIATION_FAILED',
        resourceType: 'payment',
        resourceId: paymentRow.id,
        afterState: {
          bookingId: bookingRow.id,
          reason: error instanceof Error ? error.message : 'Payment initiation error',
        },
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });

      throw error;
    }
  }

  private async checkPaymentInitIdempotency(
    tx: DbTransaction,
    actorUserId: string,
    payload: string,
    idempotencyKey: string,
    dbNow: Date,
  ): Promise<PaymentInitiationResultDto | null> {
    const requestHash = computeCanonicalRequestHash(payload);

    await tx
      .delete(inventoryIdempotencyKeys)
      .where(
        and(
          eq(inventoryIdempotencyKeys.actorUserId, actorUserId),
          eq(inventoryIdempotencyKeys.operation, 'PAYMENT_INITIATE'),
          eq(inventoryIdempotencyKeys.idempotencyKey, idempotencyKey),
          lte(inventoryIdempotencyKeys.expiresAt, dbNow),
        ),
      );

    const [existing] = await tx
      .select()
      .from(inventoryIdempotencyKeys)
      .where(
        and(
          eq(inventoryIdempotencyKeys.actorUserId, actorUserId),
          eq(inventoryIdempotencyKeys.operation, 'PAYMENT_INITIATE'),
          eq(inventoryIdempotencyKeys.idempotencyKey, idempotencyKey),
        ),
      )
      .for('update')
      .limit(1);

    if (!existing) {
      return null;
    }

    if (existing.requestHash !== requestHash) {
      throw new ConflictException({
        error: BookingErrorCode.IdempotencyConflict,
        message: 'This Idempotency-Key was already used for a different payment request.',
      });
    }

    return (existing.responseBody as PaymentInitiationResultDto | null) ?? null;
  }

  private async confirmZeroAmountBooking(
    bookingRow: typeof bookings.$inferSelect,
    actor: AuthenticatedUserContext,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ): Promise<PaymentInitiationResultDto> {
    const payCfg = this.configService.getOrThrow<PaymentConfiguration>('payment');
    const db = this.databaseService.getClient();

    const zeroConfirmOutcome = await db.transaction(async (tx) => {
      const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

      const lockedSeats = await tx
        .select()
        .from(showtimeSeats)
        .where(
          and(
            eq(showtimeSeats.showtimeId, bookingRow.showtimeId),
            eq(showtimeSeats.bookingId, bookingRow.id),
          ),
        )
        .orderBy(asc(showtimeSeats.seatId))
        .for('update');

      const soldIds = lockedSeats.map((s) => s.seatId);
      let eventPayload: {
        showtimeId: string;
        eventVersion: number;
        seats: PostCommitSeatChange[];
      } | null = null;

      if (soldIds.length > 0) {
        const updatedSeats = await tx
          .update(showtimeSeats)
          .set({
            status: 'SOLD',
            version: sql`${showtimeSeats.version} + 1`,
          })
          .where(
            and(
              eq(showtimeSeats.showtimeId, bookingRow.showtimeId),
              inArray(showtimeSeats.seatId, soldIds),
            ),
          )
          .returning();

        const [bumped] = await tx
          .update(showtimes)
          .set({ inventoryVersion: sql`${showtimes.inventoryVersion} + 1` })
          .where(eq(showtimes.id, bookingRow.showtimeId))
          .returning({ inventoryVersion: showtimes.inventoryVersion });

        eventPayload = {
          showtimeId: bookingRow.showtimeId,
          eventVersion: bumped?.inventoryVersion ?? 1,
          seats: updatedSeats.map((s) => ({
            seatId: s.seatId,
            seatLabel: s.seatLabelSnapshot ?? s.seatId,
            state: 'SOLD',
            expiresAt: null,
            seatVersion: s.version,
          })),
        };
      }

      this.bookingStateMachine.assertCanTransition(
        bookingRow.status as BookingStatusValue,
        'CONFIRMED',
        bookingRow.bookingReference,
      );

      await tx
        .update(bookings)
        .set({
          status: 'CONFIRMED',
          paymentStatusSnapshot: 'PAID',
          confirmedAt: dbNow,
        })
        .where(eq(bookings.id, bookingRow.id));

      await tx.insert(bookingStatusHistory).values({
        bookingId: bookingRow.id,
        fromStatus: bookingRow.status as BookingStatusValue,
        toStatus: 'CONFIRMED',
        actorType: 'CUSTOMER',
        changedByUserId: actor.id,
        reason: 'Booking confirmed at zero payable balance after full promo discount.',
        correlationId: bookingRow.bookingReference,
      });

      const issuedTickets = await this.ticketIssuanceService.issueTicketsForBookingWithinTx(
        tx,
        bookingRow.id,
        {
          actorType: 'CUSTOMER',
          actorUserId: actor.id,
          correlationId: bookingRow.bookingReference,
        },
      );

      if (eventPayload) {
        await this.seatRealtimeService.enqueueOutboxWithinTx(tx, {
          eventType: 'seat.sold',
          branchId: bookingRow.branchId,
          correlationId: bookingRow.bookingReference,
          ...eventPayload,
        });
      }

      const ownerRoom = bookingRow.customerId
        ? [RealtimeRoomBuilder.user(bookingRow.customerId)]
        : [];
      await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
        eventType: 'booking.confirmed',
        aggregateType: 'BOOKING',
        aggregateId: bookingRow.id,
        branchId: bookingRow.branchId,
        showtimeId: bookingRow.showtimeId,
        correlationId: bookingRow.bookingReference,
        idempotencyKey: `booking.confirmed:${bookingRow.id}`,
        targetRooms: [
          RealtimeRoomBuilder.booking(bookingRow.id),
          RealtimeRoomBuilder.branch(bookingRow.branchId),
          RealtimeRoomBuilder.adminGlobal(),
          ...ownerRoom,
        ],
        payload: {
          bookingId: bookingRow.id,
          bookingReference: bookingRow.bookingReference,
          status: 'CONFIRMED',
          paymentStatus: 'PAID',
          ticketCount: issuedTickets?.ticketNumbers.length ?? 0,
        },
      });

      if (issuedTickets && issuedTickets.newlyIssuedCount > 0) {
        await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
          eventType: 'ticket.issued',
          aggregateType: 'TICKET',
          aggregateId: bookingRow.id,
          branchId: bookingRow.branchId,
          showtimeId: bookingRow.showtimeId,
          correlationId: bookingRow.bookingReference,
          idempotencyKey: `ticket.issued:${bookingRow.id}`,
          targetRooms: [RealtimeRoomBuilder.booking(bookingRow.id), ...ownerRoom],
          payload: {
            bookingId: bookingRow.id,
            bookingReference: bookingRow.bookingReference,
            ticketCount: issuedTickets.ticketNumbers.length,
            ticketNumbers: issuedTickets.ticketNumbers,
          },
        });
      }

      return { eventPayload, issuedTickets };
    });

    if (zeroConfirmOutcome.eventPayload) {
      this.seatRealtimeService.emitAfterCommit({
        eventType: 'seat.sold',
        ...zeroConfirmOutcome.eventPayload,
        outboxEnqueued: true,
      });
    } else {
      this.outboxProcessor.scheduleImmediateFlush();
    }

    if (zeroConfirmOutcome.issuedTickets && zeroConfirmOutcome.issuedTickets.newlyIssuedCount > 0) {
      await this.ticketNotificationService.notifyTicketLifecyclePostCommit({
        type: 'TICKET_ISSUED',
        bookingId: zeroConfirmOutcome.issuedTickets.bookingId,
        bookingReference: zeroConfirmOutcome.issuedTickets.bookingReference,
        customerId: zeroConfirmOutcome.issuedTickets.customerId,
        branchName: zeroConfirmOutcome.issuedTickets.branchName,
        movieTitle: zeroConfirmOutcome.issuedTickets.movieTitle,
        ticketNumbers: zeroConfirmOutcome.issuedTickets.ticketNumbers,
        showtimeStart: zeroConfirmOutcome.issuedTickets.showtimeStart,
      });
    }

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: bookingRow.branchId,
      action: 'BOOKING_CONFIRMED_ZERO_AMOUNT',
      resourceType: 'booking',
      resourceId: bookingRow.id,
      afterState: {
        bookingReference: bookingRow.bookingReference,
      },
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    return {
      bookingId: bookingRow.id,
      bookingReference: bookingRow.bookingReference,
      paymentId: bookingRow.id,
      provider: 'none',
      paymentMethod: 'OTHER',
      status: 'PAID',
      amount: bookingRow.totalAmount,
      currency: bookingRow.currency,
      providerReference: bookingRow.bookingReference,
      redirectUrl: `${payCfg.frontendAppUrl}/payment/success?bookingId=${bookingRow.id}`,
      isSandbox: false,
      expiresAt: null,
    };
  }

  /**
   * Verifies a booking's payment directly against the configured gateway adapter.
   * Rejects forged amounts/currencies, handles idempotent retries, and applies late-payment reconciliation.
   */
  async verifyBookingPayment(
    bookingId: string,
    dto: VerifyPaymentReturnDto,
    actor?: AuthenticatedUserContext,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ): Promise<PaymentVerificationResultDto> {
    const db = this.databaseService.getClient();

    const [bookingLookup] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!bookingLookup) {
      throw new NotFoundException({
        error: BookingErrorCode.BookingNotFound,
        message: 'Booking was not found.',
      });
    }

    if (actor && bookingLookup.customerId !== actor.id) {
      throw new ForbiddenException({
        error: BookingErrorCode.BookingNotOwned,
        message: 'You are not authorized to verify payment for this booking.',
      });
    }

    const paymentRows = await db
      .select()
      .from(payments)
      .where(eq(payments.bookingId, bookingId))
      .orderBy(desc(payments.createdAt));

    const targetPayment =
      (dto.paymentId ? paymentRows.find((p) => p.id === dto.paymentId) : undefined) ??
      (dto.providerReference
        ? paymentRows.find((p) => p.providerReference === dto.providerReference)
        : undefined) ??
      paymentRows[0];

    if (!targetPayment) {
      // Zero-amount already confirmed booking check
      if (
        bookingLookup.status === 'CONFIRMED' &&
        parseDecimalToMinorUnits(bookingLookup.totalAmount) === 0n
      ) {
        return {
          verified: true,
          bookingId: bookingLookup.id,
          bookingReference: bookingLookup.bookingReference,
          bookingStatus: 'CONFIRMED',
          paymentId: bookingLookup.id,
          paymentStatus: 'PAID',
          amount: bookingLookup.totalAmount,
          currency: bookingLookup.currency,
          provider: 'none',
          providerReference: bookingLookup.bookingReference,
          requiresManualReview: false,
          message: 'Booking confirmed with zero payable balance.',
        };
      }

      throw new NotFoundException({
        error: BookingErrorCode.PaymentNotFound,
        message: 'No payment attempt exists for this booking yet.',
      });
    }

    return this.reconcilePaymentWithGateway(
      targetPayment,
      dto.valId ?? targetPayment.validationId ?? undefined,
      dto.simulatedOutcome,
      actor?.id ?? null,
      meta,
    );
  }

  async getBookingPaymentStatus(bookingId: string, customerId: string) {
    const db = this.databaseService.getClient();
    const [bookingRow] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!bookingRow) {
      throw new NotFoundException({
        error: BookingErrorCode.BookingNotFound,
        message: 'Booking was not found.',
      });
    }

    if (bookingRow.customerId !== customerId) {
      throw new ForbiddenException({
        error: BookingErrorCode.BookingNotOwned,
        message: 'You are not authorized to inspect this booking.',
      });
    }

    const [latestPayment] = await db
      .select()
      .from(payments)
      .where(eq(payments.bookingId, bookingId))
      .orderBy(desc(payments.createdAt))
      .limit(1);

    return {
      bookingId: bookingRow.id,
      bookingReference: bookingRow.bookingReference,
      bookingStatus: bookingRow.status,
      paymentStatus: bookingRow.paymentStatusSnapshot,
      requiresManualReview: bookingRow.requiresManualReview,
      reconciliationNote: bookingRow.reconciliationNote ?? null,
      totalAmount: bookingRow.totalAmount,
      currency: bookingRow.currency,
      expiresAt: bookingRow.expiresAt ? bookingRow.expiresAt.toISOString() : null,
      confirmedAt: bookingRow.confirmedAt ? bookingRow.confirmedAt.toISOString() : null,
      latestPayment: latestPayment
        ? {
            id: latestPayment.id,
            provider: latestPayment.provider,
            paymentMethod: latestPayment.paymentMethod,
            status: latestPayment.status,
            providerReference: latestPayment.providerReference ?? null,
            failureReason: latestPayment.failureReason ?? null,
            paidAt: latestPayment.paidAt ? latestPayment.paidAt.toISOString() : null,
            verifiedAt: latestPayment.verifiedAt ? latestPayment.verifiedAt.toISOString() : null,
          }
        : null,
    };
  }

  async reconcilePaymentWithGateway(
    paymentRow: typeof payments.$inferSelect,
    valId?: string,
    simulatedOutcome?: 'SUCCESS' | 'FAILED' | 'CANCELLED' | 'PENDING',
    actorUserId?: string | null,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
  ): Promise<PaymentVerificationResultDto> {
    const adapter = this.providerRegistry.getAdapter(paymentRow.provider);
    if (!adapter || !adapter.isConfigured()) {
      throw new ServiceUnavailableException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: `Payment provider ${paymentRow.provider} is unavailable to verify transaction.`,
      });
    }

    const providerResult = await adapter.verifyPayment({
      providerReference: paymentRow.providerReference ?? paymentRow.id,
      gatewaySessionKey: paymentRow.gatewaySessionKey,
      valId: valId ?? paymentRow.validationId ?? undefined,
      expectedAmount: paymentRow.amount,
      expectedCurrency: paymentRow.currency,
      simulatedOutcome,
    });

    const db = this.databaseService.getClient();

    // Check amount & currency strictly when gateway reports PAID
    let effectiveStatus: PaymentStatusValue = providerResult.status;
    let mismatchFailure: string | null = null;

    if (effectiveStatus === 'PAID') {
      if (
        !providerResult.verifiedAmount ||
        !decimalAmountsEqual(providerResult.verifiedAmount, paymentRow.amount)
      ) {
        effectiveStatus = 'FAILED';
        mismatchFailure = `Payment amount mismatch: expected ${paymentRow.amount}, gateway reported ${providerResult.verifiedAmount ?? 'missing'}.`;
      } else if (
        providerResult.verifiedCurrency &&
        providerResult.verifiedCurrency.toUpperCase() !== paymentRow.currency.toUpperCase()
      ) {
        effectiveStatus = 'FAILED';
        mismatchFailure = `Payment currency mismatch: expected ${paymentRow.currency}, gateway reported ${providerResult.verifiedCurrency}.`;
      }
    }

    const sideEffects: {
      soldEvent: {
        showtimeId: string;
        eventVersion: number;
        seats: PostCommitSeatChange[];
      } | null;
      notifyEvent: {
        type: 'PAYMENT_SUCCEEDED' | 'PAYMENT_FAILED' | 'LATE_PAYMENT_CONFLICT';
        title: string;
        customerId: string | null;
        bookingReference: string;
        branchId: string;
      } | null;
      auditAction: string | null;
      issuedTickets: IssueTicketsWithinTxResult | null;
    } = {
      soldEvent: null,
      notifyEvent: null,
      auditAction: null,
      issuedTickets: null,
    };

    const resultDto = await db.transaction(async (tx): Promise<PaymentVerificationResultDto> => {
      const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

      const [lockedPayment] = await tx
        .select()
        .from(payments)
        .where(eq(payments.id, paymentRow.id))
        .for('update')
        .limit(1);

      const [lockedBooking] = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.id, paymentRow.bookingId))
        .for('update')
        .limit(1);

      if (!lockedPayment || !lockedBooking) {
        throw new NotFoundException({
          error: BookingErrorCode.BookingNotFound,
          message: 'Payment or booking record disappeared during verification.',
        });
      }

      // Already reconciled idempotently
      if (lockedPayment.status === 'PAID' && lockedBooking.status === 'CONFIRMED') {
        return {
          verified: true,
          bookingId: lockedBooking.id,
          bookingReference: lockedBooking.bookingReference,
          bookingStatus: lockedBooking.status as BookingStatusValue,
          paymentId: lockedPayment.id,
          paymentStatus: lockedPayment.status as PaymentStatusValue,
          amount: lockedPayment.amount,
          currency: lockedPayment.currency,
          provider: lockedPayment.provider,
          providerReference: lockedPayment.providerReference ?? null,
          requiresManualReview: lockedBooking.requiresManualReview,
          message: 'Payment already verified and booking confirmed.',
        };
      }

      if (effectiveStatus === 'PAID') {
        this.paymentStateMachine.assertCanTransition(
          lockedPayment.status as PaymentStatusValue,
          'PAID',
          lockedPayment.id,
        );

        await tx
          .update(payments)
          .set({
            status: 'PAID',
            validationId: providerResult.valId ?? lockedPayment.validationId,
            bankTransactionId: providerResult.bankTransactionId ?? lockedPayment.bankTransactionId,
            paidAt: dbNow,
            verifiedAt: dbNow,
            failureReason: null,
            verificationMetadata: providerResult.rawMetadata,
          })
          .where(eq(payments.id, lockedPayment.id));

        await tx.insert(paymentTransactions).values({
          paymentId: lockedPayment.id,
          transactionReference: generateTxnReference('SCXCAP'),
          transactionType: 'CAPTURE',
          status: 'PAID',
          amount: lockedPayment.amount,
          currency: lockedPayment.currency,
          providerResponseReference: providerResult.valId ?? providerResult.providerReference,
          metadata: providerResult.rawMetadata,
        });

        const seatLinks = await tx
          .select()
          .from(bookingSeats)
          .where(eq(bookingSeats.bookingId, lockedBooking.id))
          .orderBy(asc(bookingSeats.seatId));

        const targetSeatIds = seatLinks.map((s) => s.seatId).sort();
        const lockedShowtimeSeats = await tx
          .select()
          .from(showtimeSeats)
          .where(
            and(
              eq(showtimeSeats.showtimeId, lockedBooking.showtimeId),
              inArray(showtimeSeats.seatId, targetSeatIds),
            ),
          )
          .orderBy(asc(showtimeSeats.seatId))
          .for('update');

        const [showtimeRow] = await tx
          .select()
          .from(showtimes)
          .where(eq(showtimes.id, lockedBooking.showtimeId))
          .limit(1);

        const canNormalConfirm =
          lockedBooking.status === 'PENDING' &&
          lockedShowtimeSeats.length === targetSeatIds.length &&
          lockedShowtimeSeats.every((s) => s.status === 'HELD' && s.bookingId === lockedBooking.id);

        const isLatePayment =
          lockedBooking.status === 'EXPIRED' || lockedBooking.status === 'FAILED';

        const canLateReacquire =
          isLatePayment &&
          Boolean(
            showtimeRow && showtimeRow.status !== 'CANCELLED' && showtimeRow.endTime > dbNow,
          ) &&
          lockedShowtimeSeats.length === targetSeatIds.length &&
          lockedShowtimeSeats.every((s) => s.status === 'AVAILABLE' && s.bookingId === null);

        if (canNormalConfirm || canLateReacquire) {
          this.bookingStateMachine.assertCanTransition(
            lockedBooking.status as BookingStatusValue,
            'CONFIRMED',
            lockedBooking.bookingReference,
          );

          const updatedSeats = await tx
            .update(showtimeSeats)
            .set({
              status: 'SOLD',
              bookingId: lockedBooking.id,
              version: sql`${showtimeSeats.version} + 1`,
            })
            .where(
              and(
                eq(showtimeSeats.showtimeId, lockedBooking.showtimeId),
                inArray(showtimeSeats.seatId, targetSeatIds),
              ),
            )
            .returning();

          const [bumped] = await tx
            .update(showtimes)
            .set({ inventoryVersion: sql`${showtimes.inventoryVersion} + 1` })
            .where(eq(showtimes.id, lockedBooking.showtimeId))
            .returning({ inventoryVersion: showtimes.inventoryVersion });

          sideEffects.soldEvent = {
            showtimeId: lockedBooking.showtimeId,
            eventVersion: bumped?.inventoryVersion ?? 1,
            seats: updatedSeats.map((s) => ({
              seatId: s.seatId,
              seatLabel: s.seatLabelSnapshot ?? s.seatId,
              state: 'SOLD',
              expiresAt: null,
              seatVersion: s.version,
            })),
          };

          const note = canLateReacquire
            ? 'Late verified payment reconciled: seats reacquired cleanly before any competing booking.'
            : null;

          const generatedReceipt =
            lockedBooking.receiptNumber ??
            (lockedBooking.channel === 'POS'
              ? `RCP-${lockedBooking.bookingReference.replace(/^SCX-/, '')}`
              : null);

          await tx
            .update(bookings)
            .set({
              status: 'CONFIRMED',
              paymentStatusSnapshot: 'PAID',
              confirmedAt: dbNow,
              reconciliationNote: note,
              ...(generatedReceipt ? { receiptNumber: generatedReceipt } : {}),
            })
            .where(eq(bookings.id, lockedBooking.id));

          if (lockedPayment.cashierShiftId) {
            const [lockedShift] = await tx
              .select()
              .from(cashierShifts)
              .where(eq(cashierShifts.id, lockedPayment.cashierShiftId))
              .for('update')
              .limit(1);

            if (lockedShift && lockedShift.status === 'OPEN') {
              const paymentMinor = parseDecimalToMinorUnits(lockedPayment.amount);
              const method = lockedPayment.paymentMethod as PaymentMethodValue;
              const shiftPatch: Partial<typeof cashierShifts.$inferInsert> = {
                transactionCount: lockedShift.transactionCount + 1,
              };
              if (method === 'CASH') {
                shiftPatch.cashSalesTotal = formatMinorUnitsToDecimal(
                  addMinorUnits(parseDecimalToMinorUnits(lockedShift.cashSalesTotal), paymentMinor),
                );
              } else if (method === 'CARD') {
                shiftPatch.cardSalesTotal = formatMinorUnitsToDecimal(
                  addMinorUnits(parseDecimalToMinorUnits(lockedShift.cardSalesTotal), paymentMinor),
                );
              } else if (method === 'BKASH' || method === 'NAGAD') {
                shiftPatch.mobileSalesTotal = formatMinorUnitsToDecimal(
                  addMinorUnits(
                    parseDecimalToMinorUnits(lockedShift.mobileSalesTotal),
                    paymentMinor,
                  ),
                );
              } else {
                shiftPatch.otherSalesTotal = formatMinorUnitsToDecimal(
                  addMinorUnits(
                    parseDecimalToMinorUnits(lockedShift.otherSalesTotal),
                    paymentMinor,
                  ),
                );
              }
              await tx
                .update(cashierShifts)
                .set(shiftPatch)
                .where(eq(cashierShifts.id, lockedShift.id));
            }
          }

          await tx.insert(bookingStatusHistory).values({
            bookingId: lockedBooking.id,
            fromStatus: lockedBooking.status as BookingStatusValue,
            toStatus: 'CONFIRMED',
            actorType: actorUserId ? 'CUSTOMER' : 'PROVIDER',
            changedByUserId: actorUserId ?? null,
            reason: note ?? 'Payment independently verified with provider; booking confirmed.',
            correlationId:
              providerResult.valId ?? lockedPayment.providerReference ?? lockedPayment.id,
          });

          sideEffects.issuedTickets =
            await this.ticketIssuanceService.issueTicketsForBookingWithinTx(tx, lockedBooking.id, {
              actorType: actorUserId ? 'CUSTOMER' : 'PROVIDER',
              actorUserId: actorUserId ?? null,
              correlationId: lockedBooking.bookingReference,
            });

          await this.seatRealtimeService.enqueueOutboxWithinTx(tx, {
            eventType: 'seat.sold',
            branchId: lockedBooking.branchId,
            correlationId: lockedBooking.bookingReference,
            ...sideEffects.soldEvent,
          });

          const ownerRooms = lockedBooking.customerId
            ? [RealtimeRoomBuilder.user(lockedBooking.customerId)]
            : [];
          const sharedBookingRooms = [
            RealtimeRoomBuilder.booking(lockedBooking.id),
            RealtimeRoomBuilder.branch(lockedBooking.branchId),
            RealtimeRoomBuilder.adminGlobal(),
            ...ownerRooms,
          ];

          await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
            eventType: 'payment.confirmed',
            aggregateType: 'PAYMENT',
            aggregateId: lockedPayment.id,
            branchId: lockedBooking.branchId,
            showtimeId: lockedBooking.showtimeId,
            correlationId: lockedBooking.bookingReference,
            idempotencyKey: `payment.confirmed:${lockedPayment.id}`,
            targetRooms: sharedBookingRooms,
            payload: {
              paymentId: lockedPayment.id,
              bookingId: lockedBooking.id,
              bookingReference: lockedBooking.bookingReference,
              status: 'PAID',
              amount: lockedPayment.amount,
              currency: lockedPayment.currency,
              paymentMethod: lockedPayment.paymentMethod,
            },
          });

          await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
            eventType: 'booking.confirmed',
            aggregateType: 'BOOKING',
            aggregateId: lockedBooking.id,
            branchId: lockedBooking.branchId,
            showtimeId: lockedBooking.showtimeId,
            correlationId: lockedBooking.bookingReference,
            idempotencyKey: `booking.confirmed:${lockedBooking.id}`,
            targetRooms: sharedBookingRooms,
            payload: {
              bookingId: lockedBooking.id,
              bookingReference: lockedBooking.bookingReference,
              status: 'CONFIRMED',
              paymentStatus: 'PAID',
              channel: lockedBooking.channel,
              ticketCount: sideEffects.issuedTickets?.ticketNumbers.length ?? 0,
            },
          });

          if (sideEffects.issuedTickets && sideEffects.issuedTickets.newlyIssuedCount > 0) {
            await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
              eventType: 'ticket.issued',
              aggregateType: 'TICKET',
              aggregateId: lockedBooking.id,
              branchId: lockedBooking.branchId,
              showtimeId: lockedBooking.showtimeId,
              correlationId: lockedBooking.bookingReference,
              idempotencyKey: `ticket.issued:${lockedBooking.id}`,
              targetRooms: [RealtimeRoomBuilder.booking(lockedBooking.id), ...ownerRooms],
              payload: {
                bookingId: lockedBooking.id,
                bookingReference: lockedBooking.bookingReference,
                ticketCount: sideEffects.issuedTickets.ticketNumbers.length,
                ticketNumbers: sideEffects.issuedTickets.ticketNumbers,
              },
            });
          }

          sideEffects.auditAction = canLateReacquire
            ? 'LATE_PAYMENT_REACQUIRED'
            : 'PAYMENT_VERIFIED_BOOKING_CONFIRMED';
          sideEffects.notifyEvent = {
            type: 'PAYMENT_SUCCEEDED',
            title: `Booking ${lockedBooking.bookingReference} confirmed`,
            customerId: lockedBooking.customerId ?? null,
            bookingReference: lockedBooking.bookingReference,
            branchId: lockedBooking.branchId,
          };

          return {
            verified: true,
            bookingId: lockedBooking.id,
            bookingReference: lockedBooking.bookingReference,
            bookingStatus: 'CONFIRMED',
            paymentId: lockedPayment.id,
            paymentStatus: 'PAID',
            amount: lockedPayment.amount,
            currency: lockedPayment.currency,
            provider: lockedPayment.provider,
            providerReference: lockedPayment.providerReference ?? null,
            requiresManualReview: false,
            message: note ?? 'Payment verified and booking confirmed.',
          };
        }

        // Explicit safe late-payment conflict policy: NEVER double-book!
        const conflictReason =
          'Late payment verified after held seats were released or claimed by another booking. Booking requires manual support resolution or refund.';

        await tx
          .update(bookings)
          .set({
            paymentStatusSnapshot: 'PAID',
            requiresManualReview: true,
            reconciliationNote: conflictReason,
          })
          .where(eq(bookings.id, lockedBooking.id));

        await tx.insert(bookingStatusHistory).values({
          bookingId: lockedBooking.id,
          fromStatus: lockedBooking.status as BookingStatusValue,
          toStatus: lockedBooking.status as BookingStatusValue,
          actorType: 'SYSTEM',
          reason: conflictReason,
          correlationId: lockedPayment.providerReference ?? lockedPayment.id,
        });

        await tx.insert(refunds).values({
          paymentId: lockedPayment.id,
          bookingId: lockedBooking.id,
          amount: lockedPayment.amount,
          currency: lockedPayment.currency,
          reason: conflictReason,
          status: 'PENDING',
          idempotencyKey: `late-conflict-refund:${lockedPayment.id}`,
          metadata: {
            latePaymentConflict: true,
          },
        });

        sideEffects.auditAction = 'LATE_PAYMENT_SEAT_CONFLICT_MANUAL_REVIEW';
        sideEffects.notifyEvent = {
          type: 'LATE_PAYMENT_CONFLICT',
          title: `Action required: late payment refund queued for ${lockedBooking.bookingReference}`,
          customerId: lockedBooking.customerId ?? null,
          bookingReference: lockedBooking.bookingReference,
          branchId: lockedBooking.branchId,
        };

        return {
          verified: false,
          bookingId: lockedBooking.id,
          bookingReference: lockedBooking.bookingReference,
          bookingStatus: lockedBooking.status as BookingStatusValue,
          paymentId: lockedPayment.id,
          paymentStatus: 'PAID',
          amount: lockedPayment.amount,
          currency: lockedPayment.currency,
          provider: lockedPayment.provider,
          providerReference: lockedPayment.providerReference ?? null,
          requiresManualReview: true,
          message: conflictReason,
        };
      }

      // Non-PAID outcomes (FAILED / CANCELLED / PROCESSING / PENDING)
      const reason =
        mismatchFailure ??
        providerResult.failureReason ??
        (effectiveStatus === 'CANCELLED'
          ? 'Payment was cancelled by customer on the gateway.'
          : effectiveStatus === 'FAILED'
            ? 'Payment declined or failed during verification.'
            : 'Payment verification still pending from gateway.');

      if (effectiveStatus === 'FAILED' || effectiveStatus === 'CANCELLED') {
        if (
          this.paymentStateMachine.canTransition(
            lockedPayment.status as PaymentStatusValue,
            effectiveStatus,
          )
        ) {
          await tx
            .update(payments)
            .set({
              status: effectiveStatus,
              failureReason: reason,
              verifiedAt: dbNow,
              verificationMetadata: providerResult.rawMetadata,
            })
            .where(eq(payments.id, lockedPayment.id));

          await tx.insert(paymentTransactions).values({
            paymentId: lockedPayment.id,
            transactionReference: generateTxnReference('SCXFAIL'),
            transactionType: effectiveStatus === 'CANCELLED' ? 'VOID' : 'AUTHORIZATION',
            status: effectiveStatus,
            amount: lockedPayment.amount,
            currency: lockedPayment.currency,
            metadata: { reason, ...providerResult.rawMetadata },
          });
        }

        if (lockedBooking.status === 'PENDING') {
          await tx
            .update(bookings)
            .set({
              paymentStatusSnapshot: effectiveStatus,
            })
            .where(eq(bookings.id, lockedBooking.id));
        }

        sideEffects.auditAction = mismatchFailure
          ? 'PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH'
          : `PAYMENT_${effectiveStatus}`;
        sideEffects.notifyEvent = {
          type: 'PAYMENT_FAILED',
          title: `Payment did not complete for ${lockedBooking.bookingReference}`,
          customerId: lockedBooking.customerId ?? null,
          bookingReference: lockedBooking.bookingReference,
          branchId: lockedBooking.branchId,
        };

        await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
          eventType: 'payment.failed',
          aggregateType: 'PAYMENT',
          aggregateId: lockedPayment.id,
          branchId: lockedBooking.branchId,
          showtimeId: lockedBooking.showtimeId,
          correlationId: lockedBooking.bookingReference,
          idempotencyKey: `payment.failed:${lockedPayment.id}:${effectiveStatus}`,
          targetRooms: [
            RealtimeRoomBuilder.booking(lockedBooking.id),
            RealtimeRoomBuilder.branch(lockedBooking.branchId),
            ...(lockedBooking.customerId
              ? [RealtimeRoomBuilder.user(lockedBooking.customerId)]
              : []),
          ],
          payload: {
            paymentId: lockedPayment.id,
            bookingId: lockedBooking.id,
            bookingReference: lockedBooking.bookingReference,
            status: effectiveStatus,
            reason,
          },
        });
      }

      return {
        verified: false,
        bookingId: lockedBooking.id,
        bookingReference: lockedBooking.bookingReference,
        bookingStatus: lockedBooking.status as BookingStatusValue,
        paymentId: lockedPayment.id,
        paymentStatus: effectiveStatus,
        amount: lockedPayment.amount,
        currency: lockedPayment.currency,
        provider: lockedPayment.provider,
        providerReference: lockedPayment.providerReference ?? null,
        requiresManualReview: lockedBooking.requiresManualReview,
        message: reason,
      };
    });

    if (sideEffects.soldEvent) {
      this.seatRealtimeService.emitAfterCommit({
        eventType: 'seat.sold',
        ...sideEffects.soldEvent,
        outboxEnqueued: true,
      });
    } else if (sideEffects.auditAction) {
      this.outboxProcessor.scheduleImmediateFlush();
    }

    if (sideEffects.auditAction && sideEffects.notifyEvent) {
      await this.auditService.record({
        actorUserId: actorUserId ?? null,
        branchId: sideEffects.notifyEvent.branchId,
        action: sideEffects.auditAction,
        resourceType: 'payment',
        resourceId: paymentRow.id,
        afterState: {
          bookingId: resultDto.bookingId,
          bookingReference: resultDto.bookingReference,
          paymentStatus: resultDto.paymentStatus,
          bookingStatus: resultDto.bookingStatus,
          requiresManualReview: resultDto.requiresManualReview,
          message: resultDto.message,
        },
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });

      await this.bookingNotificationService.notifyPostCommit({
        userId: sideEffects.notifyEvent.customerId,
        type: sideEffects.notifyEvent.type,
        title: sideEffects.notifyEvent.title,
        bookingId: resultDto.bookingId,
        bookingReference: resultDto.bookingReference,
        payload: {
          paymentStatus: resultDto.paymentStatus,
          bookingStatus: resultDto.bookingStatus,
        },
      });
    }

    if (sideEffects.issuedTickets && sideEffects.issuedTickets.newlyIssuedCount > 0) {
      await this.ticketNotificationService.notifyTicketLifecyclePostCommit({
        type: 'TICKET_ISSUED',
        bookingId: sideEffects.issuedTickets.bookingId,
        bookingReference: sideEffects.issuedTickets.bookingReference,
        customerId: sideEffects.issuedTickets.customerId,
        branchName: sideEffects.issuedTickets.branchName,
        movieTitle: sideEffects.issuedTickets.movieTitle,
        ticketNumbers: sideEffects.issuedTickets.ticketNumbers,
        showtimeStart: sideEffects.issuedTickets.showtimeStart,
      });
    }

    return resultDto;
  }

  /**
   * Idempotent & signature-verified webhook/IPN processor.
   */
  async processWebhook(
    providerCode: string,
    payload: Record<string, unknown>,
    headers: Record<string, string | string[] | undefined>,
    meta?: { ipAddress?: string | null; userAgent?: string | null; rawBody?: Buffer | string },
  ): Promise<{ received: boolean; duplicate: boolean; verified: boolean; eventKey: string }> {
    const adapter = this.providerRegistry.getAdapter(providerCode);
    if (!adapter || !adapter.isConfigured()) {
      throw new NotFoundException({
        error: BookingErrorCode.PaymentProviderUnavailable,
        message: `Payment provider ${providerCode} is not configured.`,
      });
    }

    const sigCheck = adapter.verifyWebhookSignature(payload, headers, meta?.rawBody);
    const parsed = adapter.parseWebhookEvent(payload);
    const db = this.databaseService.getClient();

    if (!sigCheck.valid) {
      await this.auditService.record({
        action: 'PAYMENT_WEBHOOK_INVALID_SIGNATURE',
        resourceType: 'payment_webhook',
        resourceId: parsed.eventKey,
        afterState: {
          provider: adapter.providerCode,
          reason: sigCheck.reason,
          providerReference: parsed.providerReference,
        },
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });

      throw new UnauthorizedException({
        error: BookingErrorCode.WebhookInvalidSignature,
        message: sigCheck.reason ?? 'Invalid webhook signature.',
      });
    }

    let [paymentRow] = parsed.providerReference
      ? await db
          .select()
          .from(payments)
          .where(eq(payments.providerReference, parsed.providerReference))
          .limit(1)
      : [];

    if (!paymentRow && parsed.valId) {
      [paymentRow] = await db
        .select()
        .from(payments)
        .where(eq(payments.gatewaySessionKey, parsed.valId))
        .limit(1);
    }

    // Deduplicate on (provider, eventKey) atomically via unique constraint
    let webhookEventId: string | null = null;
    try {
      const [inserted] = await db
        .insert(paymentWebhookEvents)
        .values({
          provider: adapter.providerCode,
          eventKey: parsed.eventKey,
          providerReference: parsed.providerReference || null,
          bookingId: paymentRow?.bookingId ?? null,
          paymentId: paymentRow?.id ?? null,
          eventType: parsed.eventType,
          status: 'RECEIVED',
          signatureValid: true,
          payload: parsed.redactedPayload,
        })
        .returning({ id: paymentWebhookEvents.id });
      webhookEventId = inserted?.id ?? null;
    } catch (error) {
      const { code, constraint } = getPgConstraint(error);
      if (code === '23505' && constraint === 'payment_webhook_events_provider_key_unique_idx') {
        await this.auditService.record({
          branchId: null,
          action: 'PAYMENT_WEBHOOK_DUPLICATE_IGNORED',
          resourceType: 'payment_webhook',
          resourceId: parsed.eventKey,
          afterState: {
            provider: adapter.providerCode,
            providerReference: parsed.providerReference,
          },
          ipAddress: meta?.ipAddress,
          userAgent: meta?.userAgent,
        });

        return {
          received: true,
          duplicate: true,
          verified: false,
          eventKey: parsed.eventKey,
        };
      }
      throw error;
    }

    if (!paymentRow) {
      if (webhookEventId) {
        await db
          .update(paymentWebhookEvents)
          .set({
            status: 'IGNORED',
            processingNote: 'No local payment matched providerReference.',
            processedAt: new Date(),
          })
          .where(eq(paymentWebhookEvents.id, webhookEventId));
      }
      return {
        received: true,
        duplicate: false,
        verified: false,
        eventKey: parsed.eventKey,
      };
    }

    const verification = await this.reconcilePaymentWithGateway(
      paymentRow,
      parsed.valId ?? undefined,
      parsed.statusHint === 'SUCCESS'
        ? 'SUCCESS'
        : parsed.statusHint === 'FAILED'
          ? 'FAILED'
          : parsed.statusHint === 'CANCELLED'
            ? 'CANCELLED'
            : undefined,
      null,
      meta,
    );

    if (webhookEventId) {
      await db
        .update(paymentWebhookEvents)
        .set({
          status: 'PROCESSED',
          bookingId: paymentRow.bookingId,
          paymentId: paymentRow.id,
          processingNote: verification.message,
          processedAt: new Date(),
        })
        .where(eq(paymentWebhookEvents.id, webhookEventId));
    }

    return {
      received: true,
      duplicate: false,
      verified: verification.verified,
      eventKey: parsed.eventKey,
    };
  }

  async requestRefund(
    bookingId: string,
    dto: RequestRefundDto,
    actor: AuthenticatedUserContext,
    headerIdempotencyKey: string | undefined,
    meta?: { ipAddress?: string | null; userAgent?: string | null },
    options?: { isBranchPosStaff?: boolean; activeCashierShiftId?: string | null },
  ) {
    const db = this.databaseService.getClient();
    const idempotencyKey =
      headerIdempotencyKey?.trim() || dto.idempotencyKey?.trim() || randomUUID();
    const isStaff =
      Boolean(options?.isBranchPosStaff) ||
      actor.roles.includes(RoleCode.SuperAdmin) ||
      actor.roles.includes(RoleCode.BranchManager);

    // Check existing refund for same idempotencyKey first
    const [replayedRefund] = await db
      .select()
      .from(refunds)
      .where(eq(refunds.idempotencyKey, idempotencyKey))
      .limit(1);

    if (replayedRefund) {
      if (replayedRefund.bookingId !== bookingId) {
        throw new ConflictException({
          error: BookingErrorCode.IdempotencyConflict,
          message: 'Refund Idempotency-Key belongs to a different booking.',
        });
      }
      return replayedRefund;
    }

    // Validate & create PENDING refund transactionally before calling external provider
    const prepared = await db.transaction(async (tx) => {
      const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

      const [bookingRow] = await tx
        .select()
        .from(bookings)
        .where(eq(bookings.id, bookingId))
        .for('update')
        .limit(1);

      if (!bookingRow) {
        throw new NotFoundException({
          error: BookingErrorCode.BookingNotFound,
          message: 'Booking not found.',
        });
      }

      if (!isStaff && bookingRow.customerId !== actor.id) {
        throw new ForbiddenException({
          error: BookingErrorCode.BookingNotOwned,
          message: 'You are not authorized to request a refund for this booking.',
        });
      }

      if (!isStaff) {
        const policy =
          (bookingRow.cancellationPolicySnapshot as CancellationPolicySnapshotDto | null) ??
          (await this.bookingsService.resolveCancellationPolicy(tx, bookingRow.branchId));

        if (!policy.allowCustomerCancellation) {
          throw new ConflictException({
            error: BookingErrorCode.RefundNotPermitted,
            message: policy.policySummary,
          });
        }

        if (policy.cancellationCutoffMinutes > 0 && bookingRow.showtimeStartSnapshot) {
          const cutoffMs = policy.cancellationCutoffMinutes * 60_000;
          if (dbNow.getTime() > bookingRow.showtimeStartSnapshot.getTime() - cutoffMs) {
            throw new ConflictException({
              error: BookingErrorCode.CancellationNotPermitted,
              message: `Refund window closed ${policy.cancellationCutoffMinutes} minutes before showtime start.`,
            });
          }
        }

        const hasCheckedIn = await this.ticketIssuanceService.hasCheckedInTicketsWithinTx(
          tx,
          bookingRow.id,
        );
        if (hasCheckedIn) {
          throw new ConflictException({
            error: BookingErrorCode.RefundNotPermitted,
            message: 'Customer refund is not allowed after tickets have been checked in for entry.',
          });
        }
      }

      if (
        bookingRow.status !== 'CONFIRMED' &&
        bookingRow.status !== 'PARTIALLY_REFUNDED' &&
        !(isStaff && bookingRow.requiresManualReview)
      ) {
        throw new ConflictException({
          error: BookingErrorCode.RefundNotPermitted,
          message: `Bookings in status ${bookingRow.status} are not eligible for refund.`,
        });
      }

      const [paidPayment] = await tx
        .select()
        .from(payments)
        .where(
          and(
            eq(payments.bookingId, bookingRow.id),
            inArray(payments.status, ['PAID', 'PARTIALLY_REFUNDED']),
          ),
        )
        .orderBy(desc(payments.createdAt))
        .for('update')
        .limit(1);

      if (!paidPayment) {
        throw new ConflictException({
          error: BookingErrorCode.PaymentNotFound,
          message: 'No settled paid transaction exists to refund.',
        });
      }

      const existingRefunds = await tx
        .select()
        .from(refunds)
        .where(
          and(
            eq(refunds.paymentId, paidPayment.id),
            inArray(refunds.status, ['PENDING', 'PROCESSING', 'SUCCEEDED']),
          ),
        );

      let alreadyRefundedMinor = 0n;
      for (const r of existingRefunds) {
        alreadyRefundedMinor = addMinorUnits(
          alreadyRefundedMinor,
          parseDecimalToMinorUnits(r.amount),
        );
      }

      const paymentTotalMinor = parseDecimalToMinorUnits(paidPayment.amount);
      const remainingMinor = subtractMinorUnits(paymentTotalMinor, alreadyRefundedMinor);
      if (remainingMinor <= 0n) {
        throw new ConflictException({
          error: BookingErrorCode.RefundNotPermitted,
          message: 'This payment has already been fully refunded or has a full refund pending.',
        });
      }

      const requestedMinor = dto.amount ? parseDecimalToMinorUnits(dto.amount) : remainingMinor;

      if (requestedMinor <= 0n || requestedMinor > remainingMinor) {
        throw new BadRequestException({
          error: BookingErrorCode.RefundNotPermitted,
          message: `Refund amount exceeds refundable balance (${paidPayment.currency} ${formatMinorUnitsToDecimal(remainingMinor)}).`,
        });
      }

      const refundAmountStr = formatMinorUnitsToDecimal(requestedMinor);
      const isFullRefundAfterThis =
        addMinorUnits(alreadyRefundedMinor, requestedMinor) >= paymentTotalMinor;

      const [createdRefund] = await tx
        .insert(refunds)
        .values({
          paymentId: paidPayment.id,
          bookingId: bookingRow.id,
          processedByUserId: isStaff ? actor.id : null,
          idempotencyKey,
          amount: refundAmountStr,
          currency: paidPayment.currency,
          reason: dto.reason,
          status: 'PENDING',
        })
        .returning();

      if (
        this.bookingStateMachine.canTransition(
          bookingRow.status as BookingStatusValue,
          'REFUND_PENDING',
        )
      ) {
        await tx
          .update(bookings)
          .set({ status: 'REFUND_PENDING' })
          .where(eq(bookings.id, bookingRow.id));

        await tx.insert(bookingStatusHistory).values({
          bookingId: bookingRow.id,
          fromStatus: bookingRow.status as BookingStatusValue,
          toStatus: 'REFUND_PENDING',
          actorType: isStaff ? 'ADMIN' : 'CUSTOMER',
          changedByUserId: actor.id,
          reason: `Refund requested: ${dto.reason}`,
          correlationId: createdRefund!.id,
        });
      }

      return {
        refund: createdRefund!,
        payment: paidPayment,
        booking: bookingRow,
        isFullRefundAfterThis,
      };
    });

    const adapter = this.providerRegistry.getAdapter(prepared.payment.provider);
    let providerOutcome: {
      status: 'SUCCEEDED' | 'PROCESSING' | 'FAILED' | 'PENDING' | 'CANCELLED';
      providerRefundReference: string | null;
      failureReason: string | null;
      rawMetadata: Record<string, unknown>;
    };

    if (prepared.payment.provider === 'pos_cash' || prepared.payment.paymentMethod === 'CASH') {
      providerOutcome = {
        status: 'SUCCEEDED',
        providerRefundReference: generateTxnReference('SCXCSHRFN'),
        failureReason: null,
        rawMetadata: {
          channel: 'POS',
          method: 'CASH',
          cashDrawerRefund: true,
          cashierShiftId: options?.activeCashierShiftId ?? prepared.payment.cashierShiftId ?? null,
        },
      };
    } else if (!adapter || !adapter.isConfigured() || !adapter.supportsAutomaticRefund()) {
      providerOutcome = {
        status: 'PENDING',
        providerRefundReference: null,
        failureReason: null,
        rawMetadata: { manualWorkflowRequired: true },
      };
    } else {
      providerOutcome = await adapter.initiateRefund({
        refundId: prepared.refund.id,
        providerReference: prepared.payment.providerReference ?? prepared.payment.id,
        bankTransactionId: prepared.payment.bankTransactionId ?? null,
        refundAmount: prepared.refund.amount,
        currency: prepared.refund.currency,
        reason: dto.reason,
      });
    }

    const releaseSideEffect: {
      releasedEvent: {
        showtimeId: string;
        eventVersion: number;
        seats: PostCommitSeatChange[];
      } | null;
    } = { releasedEvent: null };

    const finalRefund = await db.transaction(async (tx) => {
      const nowRes = await tx.execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`);
      const dbNow = nowRes.rows?.[0]?.db_now ? new Date(nowRes.rows[0].db_now) : new Date();

      const [updatedRefund] = await tx
        .update(refunds)
        .set({
          status: providerOutcome.status,
          providerReference: providerOutcome.providerRefundReference,
          failureReason: providerOutcome.failureReason,
          metadata: providerOutcome.rawMetadata,
          processedAt: providerOutcome.status === 'SUCCEEDED' ? dbNow : null,
        })
        .where(eq(refunds.id, prepared.refund.id))
        .returning();

      if (providerOutcome.status === 'SUCCEEDED') {
        const nextBookingStatus: BookingStatusValue = prepared.isFullRefundAfterThis
          ? 'REFUNDED'
          : 'PARTIALLY_REFUNDED';
        const nextPaymentStatus: PaymentStatusValue = prepared.isFullRefundAfterThis
          ? 'REFUNDED'
          : 'PARTIALLY_REFUNDED';

        await tx
          .update(payments)
          .set({ status: nextPaymentStatus })
          .where(eq(payments.id, prepared.payment.id));

        await tx.insert(paymentTransactions).values({
          paymentId: prepared.payment.id,
          transactionReference:
            providerOutcome.providerRefundReference ?? generateTxnReference('SCXRFN'),
          transactionType: 'REFUND',
          status: nextPaymentStatus,
          amount: prepared.refund.amount,
          currency: prepared.refund.currency,
          providerResponseReference: providerOutcome.providerRefundReference,
          metadata: providerOutcome.rawMetadata,
        });

        await tx
          .update(bookings)
          .set({
            status: nextBookingStatus,
            paymentStatusSnapshot: nextPaymentStatus,
            requiresManualReview: false,
            cancelledAt: prepared.isFullRefundAfterThis ? dbNow : prepared.booking.cancelledAt,
          })
          .where(eq(bookings.id, prepared.booking.id));

        const targetShiftId =
          options?.activeCashierShiftId ?? prepared.payment.cashierShiftId ?? null;
        if (targetShiftId && prepared.payment.paymentMethod === 'CASH') {
          const [lockedShift] = await tx
            .select()
            .from(cashierShifts)
            .where(eq(cashierShifts.id, targetShiftId))
            .for('update')
            .limit(1);

          if (lockedShift && lockedShift.status === 'OPEN') {
            const refundMinor = parseDecimalToMinorUnits(prepared.refund.amount);
            await tx
              .update(cashierShifts)
              .set({
                cashRefundsTotal: formatMinorUnitsToDecimal(
                  addMinorUnits(
                    parseDecimalToMinorUnits(lockedShift.cashRefundsTotal),
                    refundMinor,
                  ),
                ),
              })
              .where(eq(cashierShifts.id, lockedShift.id));
          }
        }

        await tx.insert(bookingStatusHistory).values({
          bookingId: prepared.booking.id,
          fromStatus: 'REFUND_PENDING',
          toStatus: nextBookingStatus,
          actorType: isStaff ? 'ADMIN' : 'PROVIDER',
          changedByUserId: actor.id,
          reason: `Refund verified (${prepared.refund.currency} ${prepared.refund.amount}).`,
          correlationId: updatedRefund!.id,
        });

        // Release SOLD seats back to AVAILABLE only on verified full refund
        if (prepared.isFullRefundAfterThis) {
          const refundedTicketIds = await this.ticketIssuanceService.syncBookingTicketsWithinTx(
            tx,
            {
              bookingId: prepared.booking.id,
              targetTicketStatus: 'REFUNDED',
              actorType: isStaff ? 'ADMIN' : 'PROVIDER',
              actorUserId: actor.id,
              reason: dto.reason,
              correlationId: updatedRefund!.id,
              dbNow,
            },
          );

          const lockedSeats = await tx
            .select()
            .from(showtimeSeats)
            .where(
              and(
                eq(showtimeSeats.showtimeId, prepared.booking.showtimeId),
                eq(showtimeSeats.bookingId, prepared.booking.id),
              ),
            )
            .orderBy(asc(showtimeSeats.seatId))
            .for('update');

          const soldSeatIds = lockedSeats.filter((s) => s.status === 'SOLD').map((s) => s.seatId);
          if (soldSeatIds.length > 0) {
            const restored = await tx
              .update(showtimeSeats)
              .set({
                status: 'AVAILABLE',
                bookingId: null,
                version: sql`${showtimeSeats.version} + 1`,
              })
              .where(
                and(
                  eq(showtimeSeats.showtimeId, prepared.booking.showtimeId),
                  inArray(showtimeSeats.seatId, soldSeatIds),
                ),
              )
              .returning();

            const [bumped] = await tx
              .update(showtimes)
              .set({ inventoryVersion: sql`${showtimes.inventoryVersion} + 1` })
              .where(eq(showtimes.id, prepared.booking.showtimeId))
              .returning({ inventoryVersion: showtimes.inventoryVersion });

            releaseSideEffect.releasedEvent = {
              showtimeId: prepared.booking.showtimeId,
              eventVersion: bumped?.inventoryVersion ?? 1,
              seats: restored.map((s) => ({
                seatId: s.seatId,
                seatLabel: s.seatLabelSnapshot ?? s.seatId,
                state: 'AVAILABLE',
                expiresAt: null,
                seatVersion: s.version,
              })),
            };

            await this.seatRealtimeService.enqueueOutboxWithinTx(tx, {
              eventType: 'seat.released',
              branchId: prepared.booking.branchId,
              correlationId: updatedRefund!.id,
              ...releaseSideEffect.releasedEvent,
            });
          }

          if (refundedTicketIds.length > 0) {
            await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
              eventType: 'ticket.cancelled',
              aggregateType: 'TICKET',
              aggregateId: prepared.booking.id,
              branchId: prepared.booking.branchId,
              showtimeId: prepared.booking.showtimeId,
              correlationId: updatedRefund!.id,
              idempotencyKey: `ticket.refunded:${updatedRefund!.id}`,
              targetRooms: [
                RealtimeRoomBuilder.booking(prepared.booking.id),
                RealtimeRoomBuilder.branch(prepared.booking.branchId),
                ...(prepared.booking.customerId
                  ? [RealtimeRoomBuilder.user(prepared.booking.customerId)]
                  : []),
              ],
              payload: {
                bookingId: prepared.booking.id,
                bookingReference: prepared.booking.bookingReference,
                status: 'REFUNDED',
                revokedCount: refundedTicketIds.length,
              },
            });
          }
        }

        const refundRooms = [
          RealtimeRoomBuilder.booking(prepared.booking.id),
          RealtimeRoomBuilder.branch(prepared.booking.branchId),
          RealtimeRoomBuilder.adminGlobal(),
          ...(prepared.booking.customerId
            ? [RealtimeRoomBuilder.user(prepared.booking.customerId)]
            : []),
        ];

        await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
          eventType: 'payment.refund.updated',
          aggregateType: 'PAYMENT',
          aggregateId: prepared.payment.id,
          branchId: prepared.booking.branchId,
          showtimeId: prepared.booking.showtimeId,
          correlationId: updatedRefund!.id,
          idempotencyKey: `payment.refund:${updatedRefund!.id}`,
          targetRooms: refundRooms,
          payload: {
            refundId: updatedRefund!.id,
            paymentId: prepared.payment.id,
            bookingId: prepared.booking.id,
            bookingReference: prepared.booking.bookingReference,
            status: updatedRefund!.status,
            amount: updatedRefund!.amount,
            currency: updatedRefund!.currency,
          },
        });

        await this.realtimePublisher.enqueueOutboxWithinTx(tx, {
          eventType: 'booking.refund.updated',
          aggregateType: 'BOOKING',
          aggregateId: prepared.booking.id,
          branchId: prepared.booking.branchId,
          showtimeId: prepared.booking.showtimeId,
          correlationId: updatedRefund!.id,
          idempotencyKey: `booking.refund:${updatedRefund!.id}`,
          targetRooms: refundRooms,
          payload: {
            bookingId: prepared.booking.id,
            bookingReference: prepared.booking.bookingReference,
            bookingStatus: nextBookingStatus,
            paymentStatus: nextPaymentStatus,
            refundAmount: updatedRefund!.amount,
          },
        });
      } else if (providerOutcome.status === 'FAILED') {
        // Revert booking back from REFUND_PENDING to previous settled state cleanly
        const restoreBookingStatus: BookingStatusValue =
          prepared.booking.status === 'CONFIRMED' ||
          prepared.booking.status === 'PARTIALLY_REFUNDED'
            ? (prepared.booking.status as BookingStatusValue)
            : 'CONFIRMED';

        await tx
          .update(bookings)
          .set({ status: restoreBookingStatus })
          .where(eq(bookings.id, prepared.booking.id));

        await tx.insert(bookingStatusHistory).values({
          bookingId: prepared.booking.id,
          fromStatus: 'REFUND_PENDING',
          toStatus: restoreBookingStatus,
          actorType: 'PROVIDER',
          reason: `Refund initiation failed: ${providerOutcome.failureReason ?? 'gateway declined'}`,
          correlationId: updatedRefund!.id,
        });
      }

      return updatedRefund!;
    });

    if (releaseSideEffect.releasedEvent) {
      this.seatRealtimeService.emitAfterCommit({
        eventType: 'seat.released',
        ...releaseSideEffect.releasedEvent,
        outboxEnqueued: true,
      });
    } else if (finalRefund.status === 'SUCCEEDED') {
      this.outboxProcessor.scheduleImmediateFlush();
    }

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: prepared.booking.branchId,
      action:
        finalRefund.status === 'SUCCEEDED'
          ? 'REFUND_COMPLETED'
          : finalRefund.status === 'FAILED'
            ? 'REFUND_FAILED'
            : 'REFUND_INITIATED',
      resourceType: 'refund',
      resourceId: finalRefund.id,
      afterState: {
        bookingId: prepared.booking.id,
        amount: finalRefund.amount,
        currency: finalRefund.currency,
        status: finalRefund.status,
      },
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    await this.bookingNotificationService.notifyPostCommit({
      userId: prepared.booking.customerId,
      type: finalRefund.status === 'SUCCEEDED' ? 'REFUND_COMPLETED' : 'REFUND_INITIATED',
      title:
        finalRefund.status === 'SUCCEEDED'
          ? `Refund completed for ${prepared.booking.bookingReference}`
          : `Refund update for ${prepared.booking.bookingReference}`,
      bookingId: prepared.booking.id,
      bookingReference: prepared.booking.bookingReference,
      payload: {
        refundStatus: finalRefund.status,
        amount: finalRefund.amount,
        currency: finalRefund.currency,
      },
    });

    return finalRefund;
  }
}
