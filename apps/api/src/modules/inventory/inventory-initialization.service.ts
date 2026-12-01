import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  branches,
  desc,
  eq,
  or,
  type ScenovixDatabase,
  screenLayoutVersions,
  screens,
  seatCategories,
  seatingSections,
  seatRows,
  seats,
  showtimes,
  showtimeSeats,
  sql,
  ticketPricingRules,
} from '@scenovix/database';
import { InventoryErrorCode, type InventoryInitializationResultDto } from '@scenovix/shared';

import { DatabaseService } from '../../database/database.service';
import { InventoryAuditService } from './inventory-audit.service';

export type DbTransaction = Parameters<Parameters<ScenovixDatabase['transaction']>[0]>[0];
export type DbExecutor = ScenovixDatabase | DbTransaction;

function decimalToCents(raw: string | number | null | undefined): number {
  const num = Number(raw ?? 0);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return Math.round(num * 100);
}

function formatCents(cents: number): string {
  return (Math.max(0, Math.round(cents)) / 100).toFixed(2);
}

@Injectable()
export class InventoryInitializationService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly inventoryAuditService: InventoryAuditService,
  ) {}

  async initializeForShowtime(
    showtimeId: string,
    actorUserId?: string,
    meta?: { ipAddress?: string; userAgent?: string },
  ): Promise<InventoryInitializationResultDto> {
    const db = this.databaseService.getClient();
    const result = await db.transaction((tx) => this.initializeWithinExecutor(tx, showtimeId));

    if (actorUserId) {
      await this.inventoryAuditService.record({
        actorUserId,
        action: 'SHOWTIME_INVENTORY_INITIALIZED',
        resourceType: 'showtime',
        resourceId: showtimeId,
        afterState: {
          layoutVersionId: result.layoutVersionId,
          initializedCount: result.initializedCount,
          alreadyPresentCount: result.alreadyPresentCount,
          excludedNonSellableCount: result.excludedNonSellableCount,
          totalInventorySeats: result.totalInventorySeats,
        },
        ipAddress: meta?.ipAddress,
        userAgent: meta?.userAgent,
      });
    }

    return result;
  }

  async initializeWithinExecutor(
    executor: DbExecutor,
    showtimeId: string,
  ): Promise<InventoryInitializationResultDto> {
    const [showtimeRow] = await executor
      .select()
      .from(showtimes)
      .where(eq(showtimes.id, showtimeId))
      .limit(1);

    if (!showtimeRow) {
      throw new NotFoundException({
        error: InventoryErrorCode.ShowtimeNotAvailable,
        message: 'Showtime not found.',
      });
    }

    if (showtimeRow.status === 'CANCELLED') {
      throw new ConflictException({
        error: InventoryErrorCode.ShowtimeNotAvailable,
        message: 'Cannot initialize inventory for a cancelled showtime.',
      });
    }

    const [layoutVersion] = await executor
      .select()
      .from(screenLayoutVersions)
      .where(eq(screenLayoutVersions.id, showtimeRow.layoutVersionId))
      .limit(1);

    if (!layoutVersion || layoutVersion.screenId !== showtimeRow.screenId) {
      throw new BadRequestException({
        error: InventoryErrorCode.InvalidSeatSelection,
        message: 'Showtime references an invalid screen layout version.',
      });
    }

    if (layoutVersion.status !== 'PUBLISHED' && layoutVersion.status !== 'ARCHIVED') {
      throw new BadRequestException({
        error: InventoryErrorCode.InvalidSeatSelection,
        message: 'Showtime inventory can only initialize from a published layout version snapshot.',
      });
    }

    const [[branchRow], [screenRow], seatJoinRows, existingInventoryRows, pricingRows] =
      await Promise.all([
        executor
          .select({ currency: branches.currency })
          .from(branches)
          .where(eq(branches.id, showtimeRow.branchId))
          .limit(1),
        executor
          .select({ screenType: screens.screenType })
          .from(screens)
          .where(eq(screens.id, showtimeRow.screenId))
          .limit(1),
        executor
          .select({
            seat: seats,
            rowLabel: seatRows.rowLabel,
            sectionName: seatingSections.name,
            categorySellable: seatCategories.isSellable,
            categoryMultiplier: seatCategories.basePriceMultiplier,
          })
          .from(seats)
          .innerJoin(seatRows, eq(seatRows.id, seats.rowId))
          .innerJoin(seatingSections, eq(seatingSections.id, seats.sectionId))
          .innerJoin(seatCategories, eq(seatCategories.id, seats.categoryId))
          .where(eq(seats.layoutVersionId, showtimeRow.layoutVersionId)),
        executor
          .select({ seatId: showtimeSeats.seatId })
          .from(showtimeSeats)
          .where(eq(showtimeSeats.showtimeId, showtimeId)),
        executor
          .select()
          .from(ticketPricingRules)
          .where(
            and(
              eq(ticketPricingRules.isActive, true),
              or(
                eq(ticketPricingRules.showtimeId, showtimeId),
                eq(ticketPricingRules.branchId, showtimeRow.branchId),
              ),
            ),
          )
          .orderBy(desc(ticketPricingRules.priority)),
      ]);

    const currency = showtimeRow.pricingCurrency ?? branchRow?.currency ?? 'USD';
    const existingSeatIds = new Set(existingInventoryRows.map((r) => r.seatId));

    const sellableRows = seatJoinRows.filter(
      (entry) => entry.seat.status === 'ACTIVE' && entry.seat.isSellable && entry.categorySellable,
    );
    const excludedNonSellableCount = seatJoinRows.length - sellableRows.length;

    const toInsert = sellableRows.filter((entry) => !existingSeatIds.has(entry.seat.id));

    let insertedCount = 0;
    let inventoryVersion = showtimeRow.inventoryVersion;

    if (toInsert.length > 0) {
      const baseShowtimeCents = showtimeRow.basePrice
        ? decimalToCents(showtimeRow.basePrice)
        : 1400;

      const values = toInsert.map((entry) => {
        const showtimeRule = pricingRows.find(
          (r) => r.showtimeId === showtimeId && r.seatCategoryId === entry.seat.categoryId,
        );
        const branchRule = pricingRows.find(
          (r) =>
            r.showtimeId === null &&
            r.branchId === showtimeRow.branchId &&
            r.seatCategoryId === entry.seat.categoryId &&
            (r.screenType === null || r.screenType === screenRow?.screenType),
        );

        let priceCents: number;
        if (showtimeRule) {
          priceCents =
            decimalToCents(showtimeRule.basePrice) +
            Math.round(Number(showtimeRule.categoryAdjustment ?? 0) * 100);
        } else if (branchRule && !showtimeRow.basePrice) {
          priceCents =
            decimalToCents(branchRule.basePrice) +
            Math.round(Number(branchRule.categoryAdjustment ?? 0) * 100);
        } else {
          const multiplier = Number(entry.categoryMultiplier ?? 1);
          priceCents = Math.round(
            baseShowtimeCents * (Number.isFinite(multiplier) ? multiplier : 1),
          );
        }

        return {
          showtimeId,
          layoutVersionId: showtimeRow.layoutVersionId,
          seatId: entry.seat.id,
          sectionId: entry.seat.sectionId,
          rowId: entry.seat.rowId,
          categoryId: entry.seat.categoryId,
          seatLabelSnapshot: entry.seat.seatLabel,
          sectionNameSnapshot: entry.sectionName,
          rowLabelSnapshot: entry.rowLabel,
          seatNumberSnapshot: entry.seat.seatNumber,
          xPositionSnapshot: entry.seat.xPosition,
          yPositionSnapshot: entry.seat.yPosition,
          isAccessibleSnapshot: entry.seat.isAccessible,
          status: 'AVAILABLE' as const,
          price: formatCents(priceCents),
          currency,
        };
      });

      const inserted = await executor
        .insert(showtimeSeats)
        .values(values)
        .onConflictDoNothing({
          target: [showtimeSeats.showtimeId, showtimeSeats.seatId],
        })
        .returning({ id: showtimeSeats.id });

      insertedCount = inserted.length;

      if (insertedCount > 0) {
        const [bumped] = await executor
          .update(showtimes)
          .set({
            inventoryVersion: sql`${showtimes.inventoryVersion} + 1`,
          })
          .where(eq(showtimes.id, showtimeId))
          .returning({ inventoryVersion: showtimes.inventoryVersion });
        inventoryVersion = bumped?.inventoryVersion ?? inventoryVersion;
      }
    }

    return {
      showtimeId,
      layoutVersionId: showtimeRow.layoutVersionId,
      initializedCount: insertedCount,
      alreadyPresentCount: existingSeatIds.size,
      excludedNonSellableCount,
      totalInventorySeats: existingSeatIds.size + insertedCount,
      inventoryVersion,
    };
  }
}
