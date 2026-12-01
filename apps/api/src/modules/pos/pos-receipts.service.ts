import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  asc,
  bookings,
  bookingSeats,
  branches,
  desc,
  eq,
  inArray,
  payments,
  posReceiptPrints,
  posTerminals,
  userProfiles,
  users,
} from '@scenovix/database';
import {
  BookingErrorCode,
  type BookingStatusValue,
  type PaymentMethodValue,
  type PaymentStatusValue,
  PermissionCode,
  type PosReceiptDto,
  type PosReceiptPrintLogDto,
  type ReceiptPaperWidth,
} from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../database/database.service';
import { AuditService } from '../audit/audit.service';
import type { RecordReceiptPrintDto } from './dto/pos.dto';
import { PosAccessService } from './pos-access.service';
import { buildReceiptNumberFromBookingRef } from './pos-math.utils';
import { PosRealtimeService } from './pos-realtime.service';

@Injectable()
export class PosReceiptsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly posAccessService: PosAccessService,
    private readonly auditService: AuditService,
    private readonly posRealtimeService: PosRealtimeService,
  ) {}

  async getReceiptByBookingId(
    actor: AuthenticatedUserContext,
    bookingId: string,
  ): Promise<PosReceiptDto> {
    const db = this.databaseService.getClient();
    const [bookingRow] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!bookingRow) {
      throw new NotFoundException({
        error: BookingErrorCode.BookingNotFound,
        message: 'Booking receipt was not found.',
      });
    }

    await this.posAccessService.verifyEmployeeAccessToTargetBranch(actor, bookingRow.branchId);

    const [[branchRow], seatRows, paymentRows, terminalRowList, printRows] = await Promise.all([
      db.select().from(branches).where(eq(branches.id, bookingRow.branchId)).limit(1),
      db
        .select()
        .from(bookingSeats)
        .where(eq(bookingSeats.bookingId, bookingRow.id))
        .orderBy(asc(bookingSeats.seatLabelSnapshot)),
      db
        .select()
        .from(payments)
        .where(eq(payments.bookingId, bookingRow.id))
        .orderBy(desc(payments.createdAt)),
      bookingRow.terminalId
        ? db.select().from(posTerminals).where(eq(posTerminals.id, bookingRow.terminalId)).limit(1)
        : Promise.resolve([]),
      db
        .select()
        .from(posReceiptPrints)
        .where(eq(posReceiptPrints.bookingId, bookingRow.id))
        .orderBy(desc(posReceiptPrints.copyNumber)),
    ]);

    const userIds = Array.from(
      new Set([
        ...(bookingRow.soldByEmployeeId ? [bookingRow.soldByEmployeeId] : []),
        ...printRows.map((p) => p.printedByUserId),
      ]),
    );
    const printTerminalIds = Array.from(
      new Set(printRows.map((p) => p.terminalId).filter((id): id is string => Boolean(id))),
    );

    const [userRows, printTermRows] = await Promise.all([
      userIds.length > 0
        ? db
            .select({
              id: users.id,
              email: users.email,
              displayName: userProfiles.displayName,
              firstName: userProfiles.firstName,
              lastName: userProfiles.lastName,
            })
            .from(users)
            .leftJoin(userProfiles, eq(userProfiles.userId, users.id))
            .where(inArray(users.id, userIds))
        : Promise.resolve([]),
      printTerminalIds.length > 0
        ? db.select().from(posTerminals).where(inArray(posTerminals.id, printTerminalIds))
        : Promise.resolve([]),
    ]);

    const userMap = new Map(userRows.map((u) => [u.id, u]));
    const termMap = new Map(printTermRows.map((t) => [t.id, t]));
    const terminal = terminalRowList[0] ?? null;
    const latestPay = paymentRows[0] ?? null;

    const formatName = (uid: string | null | undefined) => {
      if (!uid) return null;
      const u = userMap.get(uid);
      if (!u) return null;
      return u.displayName || `${u.firstName ?? ''} ${u.lastName ?? ''}`.trim() || u.email;
    };

    const printHistory: PosReceiptPrintLogDto[] = printRows.map((p) => ({
      id: p.id,
      copyNumber: p.copyNumber,
      isReprint: p.isReprint,
      paperWidth: (p.paperWidth as ReceiptPaperWidth) || '80mm',
      reason: p.reason ?? null,
      printedByUserId: p.printedByUserId,
      printedByName: formatName(p.printedByUserId),
      terminalCode: p.terminalId ? (termMap.get(p.terminalId)?.terminalCode ?? null) : null,
      printedAt: p.printedAt.toISOString(),
    }));

    const addressParts = [
      branchRow?.address,
      branchRow?.city,
      branchRow?.stateDivision,
      branchRow?.postalCode,
      branchRow?.country,
    ].filter(Boolean);

    const printerCfg =
      (terminal?.printerConfig as { paperWidth?: ReceiptPaperWidth; footerNote?: string } | null) ??
      null;

    return {
      bookingId: bookingRow.id,
      bookingReference: bookingRow.bookingReference,
      receiptNumber:
        bookingRow.receiptNumber ?? buildReceiptNumberFromBookingRef(bookingRow.bookingReference),
      branchId: bookingRow.branchId,
      branchName: bookingRow.branchNameSnapshot ?? branchRow?.name ?? 'Scenovix Cinema',
      branchAddress: addressParts.length > 0 ? addressParts.join(', ') : null,
      branchPhone: branchRow?.phone ?? null,
      cinemaName: bookingRow.cinemaNameSnapshot ?? 'Scenovix Multiplex',
      screenName: bookingRow.screenNameSnapshot ?? 'Screen 1',
      movieTitle: bookingRow.movieTitleSnapshot ?? 'Feature Presentation',
      showtimeStart: bookingRow.showtimeStartSnapshot
        ? bookingRow.showtimeStartSnapshot.toISOString()
        : null,
      branchTimezone: bookingRow.branchTimezoneSnapshot ?? branchRow?.timezone ?? 'UTC',
      terminalCode: terminal?.terminalCode ?? null,
      terminalName: terminal?.name ?? null,
      cashierName: formatName(bookingRow.soldByEmployeeId),
      cashierShiftId: bookingRow.cashierShiftId ?? null,
      customerName: bookingRow.customerNameSnapshot ?? 'Walk-in Guest',
      customerPhone: bookingRow.customerPhoneSnapshot ?? null,
      customerEmail: bookingRow.customerEmailSnapshot ?? null,
      seats: seatRows.map((s) => ({
        seatLabel: s.seatLabelSnapshot,
        rowLabel: s.rowLabelSnapshot ?? '',
        sectionName: s.sectionNameSnapshot ?? '',
        categoryName: s.categoryNameSnapshot,
        unitPrice: s.unitPriceSnapshot ?? s.ticketPrice,
        finalPrice: s.ticketPrice,
      })),
      subtotal: bookingRow.subtotal,
      discountAmount: bookingRow.discountAmount,
      serviceFeeAmount: bookingRow.serviceFeeAmount,
      taxAmount: bookingRow.taxAmount,
      totalAmount: bookingRow.totalAmount,
      currency: bookingRow.currency,
      paymentMethod: (latestPay?.paymentMethod as PaymentMethodValue) ?? null,
      paymentStatus: (latestPay?.status ?? bookingRow.paymentStatusSnapshot) as PaymentStatusValue,
      amountTendered: latestPay?.amountTendered ?? null,
      changeGiven: latestPay?.changeGiven ?? null,
      bookingStatus: bookingRow.status as BookingStatusValue,
      issuedAt: (bookingRow.confirmedAt ?? bookingRow.createdAt).toISOString(),
      footerNote: printerCfg?.footerNote ?? 'Thank you for visiting Scenovix.',
      defaultPaperWidth: printerCfg?.paperWidth ?? '80mm',
      printCount: printRows.length,
      printHistory,
    };
  }

  async recordReceiptPrint(
    actor: AuthenticatedUserContext,
    bookingId: string,
    dto: RecordReceiptPrintDto,
    meta?: { ipAddress?: string | null },
  ): Promise<PosReceiptDto> {
    const db = this.databaseService.getClient();
    const [bookingRow] = await db
      .select()
      .from(bookings)
      .where(eq(bookings.id, bookingId))
      .limit(1);

    if (!bookingRow) {
      throw new NotFoundException({
        error: BookingErrorCode.BookingNotFound,
        message: 'Booking receipt was not found.',
      });
    }

    await this.posAccessService.verifyEmployeeAccessToTargetBranch(actor, bookingRow.branchId);

    const existingPrints = await db
      .select({ copyNumber: posReceiptPrints.copyNumber })
      .from(posReceiptPrints)
      .where(eq(posReceiptPrints.bookingId, bookingRow.id))
      .orderBy(desc(posReceiptPrints.copyNumber));

    const nextCopyNumber = (existingPrints[0]?.copyNumber ?? 0) + 1;
    const isReprint = nextCopyNumber > 1 || Boolean(dto.isReprint);

    if (isReprint && !actor.permissions.includes(PermissionCode.PosReceiptsReprint)) {
      throw new ForbiddenException({
        error: 'FORBIDDEN',
        message: 'Receipt reprinting requires pos.receipts.reprint authorization.',
      });
    }

    await db.insert(posReceiptPrints).values({
      bookingId: bookingRow.id,
      branchId: bookingRow.branchId,
      terminalId: bookingRow.terminalId ?? null,
      printedByUserId: actor.id,
      copyNumber: nextCopyNumber,
      isReprint,
      paperWidth: dto.paperWidth ?? '80mm',
      reason: dto.reason?.trim() || (isReprint ? 'Cashier/Supervisor receipt reprint' : null),
    });

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: bookingRow.branchId,
      action: isReprint ? 'POS_RECEIPT_REPRINTED' : 'POS_RECEIPT_PRINTED',
      resourceType: 'BOOKING',
      resourceId: bookingRow.id,
      afterState: {
        copyNumber: nextCopyNumber,
        isReprint,
        paperWidth: dto.paperWidth ?? '80mm',
        reason: dto.reason ?? null,
      },
      ipAddress: meta?.ipAddress ?? undefined,
    });

    this.posRealtimeService.emitBranchEventAfterCommit('pos.receipt.printed', bookingRow.branchId, {
      bookingId: bookingRow.id,
      summary: { copyNumber: nextCopyNumber, isReprint },
    });

    return this.getReceiptByBookingId(actor, bookingId);
  }
}
