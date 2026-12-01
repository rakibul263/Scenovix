import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import {
  and,
  bookingDiscounts,
  bookings,
  branchSettings,
  desc,
  discounts,
  eq,
  inArray,
  isNull,
  ne,
  or,
  screens,
  seatCategories,
  showtimeSeats,
  sql,
  ticketPricingRules,
} from '@scenovix/database';
import {
  addMinorUnits,
  type AppliedDiscountBreakdownDto,
  BookingErrorCode,
  type BookingPriceBreakdownDto,
  clampNonNegativeMinorUnits,
  computePercentageMinorUnits,
  formatMinorUnitsToDecimal,
  parseDecimalToMinorUnits,
  subtractMinorUnits,
} from '@scenovix/shared';

import type { DbExecutor } from '../inventory/inventory-initialization.service';

export interface PricedSeatItem {
  showtimeSeatId: string;
  seatId: string;
  seatLabel: string;
  rowLabel: string | null;
  sectionName: string | null;
  categoryName: string;
  unitPrice: string;
  ticketPrice: string;
  currency: string;
}

export interface CalculatedBookingPricing {
  pricedSeats: PricedSeatItem[];
  breakdown: BookingPriceBreakdownDto;
  discountRow: typeof discounts.$inferSelect | null;
}

function classifyBranchLocalSchedule(
  startTime: Date,
  timezone: string,
): {
  dayType: 'WEEKDAY' | 'WEEKEND';
  timeWindow: 'MORNING' | 'MATINEE' | 'EVENING' | 'LATE_NIGHT';
} {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone || 'UTC',
    weekday: 'short',
    hour: 'numeric',
    hour12: false,
  }).formatToParts(startTime);

  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const hourRaw = Number(parts.find((p) => p.type === 'hour')?.value ?? '14');
  const hour = Number.isFinite(hourRaw) ? hourRaw % 24 : 14;

  const dayType = weekday === 'Sat' || weekday === 'Sun' ? 'WEEKEND' : 'WEEKDAY';
  const timeWindow =
    hour < 12 ? 'MORNING' : hour < 17 ? 'MATINEE' : hour < 21 ? 'EVENING' : 'LATE_NIGHT';

  return { dayType, timeWindow };
}

@Injectable()
export class BookingPricingService {
  async calculateWithinExecutor(
    tx: DbExecutor,
    params: {
      branchId: string;
      branchTimezone: string;
      branchCurrency: string;
      movieId: string;
      showtimeId: string;
      screenId: string;
      showtimeStart: Date;
      pricingCurrency: string | null;
      customerId?: string | null;
      seatIds: string[];
      promoCode?: string;
      dbNow: Date;
      lockDiscountRowForConsumption: boolean;
    },
  ): Promise<CalculatedBookingPricing> {
    const [screenRow, [settingsRow], seatRows, pricingRules] = await Promise.all([
      tx
        .select({ screenType: screens.screenType })
        .from(screens)
        .where(eq(screens.id, params.screenId))
        .limit(1)
        .then((r) => r[0]),
      tx.select().from(branchSettings).where(eq(branchSettings.branchId, params.branchId)).limit(1),
      tx
        .select({
          showtimeSeat: showtimeSeats,
          categoryName: seatCategories.name,
        })
        .from(showtimeSeats)
        .leftJoin(seatCategories, eq(seatCategories.id, showtimeSeats.categoryId))
        .where(
          and(
            eq(showtimeSeats.showtimeId, params.showtimeId),
            inArray(showtimeSeats.seatId, params.seatIds),
          ),
        ),
      tx
        .select()
        .from(ticketPricingRules)
        .where(
          and(
            eq(ticketPricingRules.isActive, true),
            or(
              eq(ticketPricingRules.showtimeId, params.showtimeId),
              eq(ticketPricingRules.branchId, params.branchId),
            ),
            or(
              isNull(ticketPricingRules.validFrom),
              sql`${ticketPricingRules.validFrom} <= ${params.dbNow}`,
            ),
            or(
              isNull(ticketPricingRules.validUntil),
              sql`${ticketPricingRules.validUntil} >= ${params.dbNow}`,
            ),
          ),
        )
        .orderBy(desc(ticketPricingRules.priority)),
    ]);

    const seatById = new Map(
      seatRows.map((row) => [
        row.showtimeSeat.seatId,
        { seat: row.showtimeSeat, categoryName: row.categoryName ?? 'Standard' },
      ]),
    );
    const { dayType, timeWindow } = classifyBranchLocalSchedule(
      params.showtimeStart,
      params.branchTimezone,
    );

    const currency = params.pricingCurrency || params.branchCurrency || 'USD';
    const pricingNotes: string[] = [];
    let seatSubtotalMinor = 0n;
    const pricedSeats: PricedSeatItem[] = [];

    for (const seatId of params.seatIds) {
      const seatEntry = seatById.get(seatId);
      if (!seatEntry) {
        throw new ConflictException({
          error: BookingErrorCode.ShowtimeNotBookable,
          message: 'One or more held seats are no longer present in showtime inventory.',
        });
      }
      const seat = seatEntry.seat;

      const inventoryMinor = parseDecimalToMinorUnits(seat.price);
      // Evaluate schedule-aware rule (dayType / timeWindow) ONLY when an explicit time/day-specific rule matches
      // alongside generic rules, so day-of-week or matinee/evening surcharges take effect cleanly.
      const matchedSpecificScheduleRule = pricingRules.find((rule) => {
        if (rule.seatCategoryId !== seat.categoryId) return false;
        if (rule.showtimeId && rule.showtimeId !== params.showtimeId) return false;
        if (rule.screenType && screenRow?.screenType && rule.screenType !== screenRow.screenType) {
          return false;
        }
        const dayMatch = rule.dayType === dayType;
        const windowMatch = rule.timeWindow === timeWindow;
        return (
          (dayMatch && (rule.timeWindow === 'ALL' || windowMatch)) ||
          (windowMatch && (rule.dayType === 'ALL' || dayMatch))
        );
      });

      let ticketMinor = inventoryMinor;
      if (matchedSpecificScheduleRule) {
        ticketMinor = clampNonNegativeMinorUnits(
          addMinorUnits(
            parseDecimalToMinorUnits(matchedSpecificScheduleRule.basePrice),
            parseDecimalToMinorUnits(matchedSpecificScheduleRule.categoryAdjustment),
          ),
        );
        const note = `Applied ${matchedSpecificScheduleRule.name} (${dayType} / ${timeWindow})`;
        if (!pricingNotes.includes(note)) {
          pricingNotes.push(note);
        }
      }

      seatSubtotalMinor = addMinorUnits(seatSubtotalMinor, ticketMinor);
      const formattedTicket = formatMinorUnitsToDecimal(ticketMinor);

      pricedSeats.push({
        showtimeSeatId: seat.id,
        seatId: seat.seatId,
        seatLabel: seat.seatLabelSnapshot ?? seat.seatId,
        rowLabel: seat.rowLabelSnapshot ?? null,
        sectionName: seat.sectionNameSnapshot ?? null,
        categoryName: seatEntry.categoryName,
        unitPrice: seat.price,
        ticketPrice: formattedTicket,
        currency: seat.currency || currency,
      });
    }

    let discountAmountMinor = 0n;
    let appliedDiscount: AppliedDiscountBreakdownDto | null = null;
    let discountRow: typeof discounts.$inferSelect | null = null;

    const cleanPromo = params.promoCode?.trim().toUpperCase();
    if (cleanPromo) {
      const baseQuery = tx
        .select()
        .from(discounts)
        .where(sql`upper(${discounts.code}) = ${cleanPromo}`)
        .limit(1);

      const [foundDiscount] = params.lockDiscountRowForConsumption
        ? await baseQuery.for('update')
        : await baseQuery;

      if (!foundDiscount || !foundDiscount.isActive) {
        throw new BadRequestException({
          error: BookingErrorCode.PromoInvalid,
          message: `Promo code ${cleanPromo} is invalid or inactive.`,
        });
      }

      if (params.dbNow < foundDiscount.validFrom || params.dbNow > foundDiscount.validUntil) {
        throw new BadRequestException({
          error: BookingErrorCode.PromoExpired,
          message: `Promo code ${cleanPromo} is not active at this time.`,
        });
      }

      if (foundDiscount.branchId && foundDiscount.branchId !== params.branchId) {
        throw new BadRequestException({
          error: BookingErrorCode.PromoNotEligible,
          message: `Promo code ${cleanPromo} is not valid at this cinema branch.`,
        });
      }

      if (foundDiscount.movieId && foundDiscount.movieId !== params.movieId) {
        throw new BadRequestException({
          error: BookingErrorCode.PromoNotEligible,
          message: `Promo code ${cleanPromo} is not valid for this movie.`,
        });
      }

      if (foundDiscount.showtimeId && foundDiscount.showtimeId !== params.showtimeId) {
        throw new BadRequestException({
          error: BookingErrorCode.PromoNotEligible,
          message: `Promo code ${cleanPromo} is not valid for this showtime.`,
        });
      }

      const minPurchaseMinor = parseDecimalToMinorUnits(foundDiscount.minBookingAmount);
      if (seatSubtotalMinor < minPurchaseMinor) {
        throw new BadRequestException({
          error: BookingErrorCode.PromoNotEligible,
          message: `Promo code ${cleanPromo} requires a minimum booking subtotal of ${currency} ${formatMinorUnitsToDecimal(minPurchaseMinor)}.`,
        });
      }

      if (
        foundDiscount.usageLimit !== null &&
        foundDiscount.usageCount >= foundDiscount.usageLimit
      ) {
        throw new ConflictException({
          error: BookingErrorCode.PromoUsageExceeded,
          message: `Promo code ${cleanPromo} has reached its global redemption limit.`,
        });
      }

      if (foundDiscount.perUserLimit !== null) {
        if (!params.customerId) {
          throw new BadRequestException({
            error: BookingErrorCode.PromoNotEligible,
            message: `Promo code ${cleanPromo} requires a registered customer account.`,
          });
        }
        const perUserCountRows = await tx
          .select({ totalUsed: sql<number>`count(*)::int` })
          .from(bookingDiscounts)
          .innerJoin(bookings, eq(bookings.id, bookingDiscounts.bookingId))
          .where(
            and(
              eq(bookingDiscounts.discountId, foundDiscount.id),
              eq(bookings.customerId, params.customerId),
              ne(bookings.status, 'CANCELLED'),
              ne(bookings.status, 'EXPIRED'),
              ne(bookings.status, 'FAILED'),
            ),
          );
        const totalUsed = perUserCountRows[0]?.totalUsed ?? 0;

        if (totalUsed >= foundDiscount.perUserLimit) {
          throw new ConflictException({
            error: BookingErrorCode.PromoUsageExceeded,
            message: `You have already reached the per-customer redemption limit for promo code ${cleanPromo}.`,
          });
        }
      }

      if (foundDiscount.discountType === 'FIXED') {
        discountAmountMinor = parseDecimalToMinorUnits(foundDiscount.discountValue);
      } else {
        discountAmountMinor = computePercentageMinorUnits(
          seatSubtotalMinor,
          foundDiscount.discountValue,
        );
        if (foundDiscount.maxDiscountAmount) {
          const capMinor = parseDecimalToMinorUnits(foundDiscount.maxDiscountAmount);
          if (discountAmountMinor > capMinor) {
            discountAmountMinor = capMinor;
          }
        }
      }

      if (discountAmountMinor > seatSubtotalMinor) {
        discountAmountMinor = seatSubtotalMinor;
      }

      discountRow = foundDiscount;
      appliedDiscount = {
        discountId: foundDiscount.id,
        code: foundDiscount.code,
        name: foundDiscount.name,
        discountType: foundDiscount.discountType,
        discountValue: foundDiscount.discountValue,
        discountAmount: formatMinorUnitsToDecimal(discountAmountMinor),
      };
    }

    const discountedSubtotalMinor = clampNonNegativeMinorUnits(
      subtractMinorUnits(seatSubtotalMinor, discountAmountMinor),
    );

    // Strictly use configured branch settings; never invent tax rates or service fees.
    const serviceFeeMinor = settingsRow
      ? parseDecimalToMinorUnits(settingsRow.serviceFeeAmount)
      : 0n;
    const taxRatePercentStr = settingsRow?.taxRatePercent ?? '0.00';
    const taxBaseMinor = addMinorUnits(discountedSubtotalMinor, serviceFeeMinor);
    const taxMinor = computePercentageMinorUnits(taxBaseMinor, taxRatePercentStr);
    const totalMinor = addMinorUnits(taxBaseMinor, taxMinor);

    return {
      pricedSeats,
      discountRow,
      breakdown: {
        seatCount: pricedSeats.length,
        seatSubtotal: formatMinorUnitsToDecimal(seatSubtotalMinor),
        categoryAdjustmentSummary: `${pricedSeats.length} seat(s) calculated from authoritative showtime inventory`,
        discountAmount: formatMinorUnitsToDecimal(discountAmountMinor),
        appliedDiscount,
        serviceFeeAmount: formatMinorUnitsToDecimal(serviceFeeMinor),
        taxRatePercent: taxRatePercentStr,
        taxAmount: formatMinorUnitsToDecimal(taxMinor),
        totalAmount: formatMinorUnitsToDecimal(totalMinor),
        currency,
        pricingRuleNotes: pricingNotes,
      },
    };
  }
}
