import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  branches,
  branchSettings,
  cinemas,
  eq,
  isNull,
  layoutElements,
  movieMedia,
  movies,
  screenLayoutVersions,
  screens,
  seatCategories,
  seatHolds,
  seatingSections,
  seatRows,
  seats,
  showtimes,
  showtimeSeats,
  sql,
  systemSettings,
} from '@scenovix/database';
import {
  type AdminShowtimeInventorySeatDto,
  type CanonicalSeatStateValue,
  type HoldChannelValue,
  InventoryErrorCode,
  type ShowtimeInventorySeatDto,
  type ShowtimeSeatMapResponseDto,
  utcToBranchLocalParts,
} from '@scenovix/shared';

import { DatabaseService } from '../../database/database.service';
import { InventoryInitializationService } from './inventory-initialization.service';
import { SeatStateMachineService } from './seat-state-machine.service';

@Injectable()
export class SeatAvailabilityService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly initializationService: InventoryInitializationService,
    private readonly stateMachine: SeatStateMachineService,
  ) {}

  async getPublicShowtimeSeatMap(showtimeId: string): Promise<ShowtimeSeatMapResponseDto> {
    return this.buildSeatMap(showtimeId, { allowNonPublicShowtime: false });
  }

  async getOperationalShowtimeSeatMap(showtimeId: string): Promise<ShowtimeSeatMapResponseDto> {
    return this.buildSeatMap(showtimeId, { allowNonPublicShowtime: true });
  }

  async getAdminInventoryDetails(showtimeId: string): Promise<{
    map: ShowtimeSeatMapResponseDto;
    seats: AdminShowtimeInventorySeatDto[];
  }> {
    const db = this.databaseService.getClient();
    const map = await this.buildSeatMap(showtimeId, { allowNonPublicShowtime: true });

    const [timeRow] = await db
      .execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`)
      .then((res) => res.rows ?? []);
    const dbNow = timeRow?.db_now ? new Date(timeRow.db_now) : new Date();

    const activeHoldRows = await db
      .select()
      .from(seatHolds)
      .where(and(eq(seatHolds.showtimeId, showtimeId), isNull(seatHolds.releasedAt)));
    const holdBySeatId = new Map(activeHoldRows.map((h) => [h.seatId, h]));

    const inventoryRows = await db
      .select({
        inv: showtimeSeats,
        seat: seats,
        rowLabel: seatRows.rowLabel,
        sectionCode: seatingSections.sectionCode,
        sectionName: seatingSections.name,
        categoryName: seatCategories.name,
        categoryCode: seatCategories.code,
        categoryColorHex: seatCategories.colorHex,
      })
      .from(showtimeSeats)
      .innerJoin(seats, eq(seats.id, showtimeSeats.seatId))
      .innerJoin(seatRows, eq(seatRows.id, seats.rowId))
      .innerJoin(seatingSections, eq(seatingSections.id, seats.sectionId))
      .innerJoin(seatCategories, eq(seatCategories.id, seats.categoryId))
      .where(eq(showtimeSeats.showtimeId, showtimeId))
      .orderBy(asc(seatingSections.displayOrder), asc(seatRows.rowOrder), asc(seats.seatNumber));

    const adminSeats: AdminShowtimeInventorySeatDto[] = inventoryRows.map((entry) => {
      const hold = holdBySeatId.get(entry.inv.seatId);
      const isHoldUnexpired = Boolean(
        hold && hold.status === 'ACTIVE' && hold.expiresAt.getTime() > dbNow.getTime(),
      );

      let effectiveState: CanonicalSeatStateValue = this.stateMachine.normalizeState(
        entry.inv.status,
      );
      if (effectiveState === 'HELD' && !isHoldUnexpired) {
        effectiveState = 'AVAILABLE';
      }

      return {
        showtimeSeatId: entry.inv.id,
        seatId: entry.inv.seatId,
        sectionId: entry.inv.sectionId ?? entry.seat.sectionId,
        rowId: entry.inv.rowId ?? entry.seat.rowId,
        categoryId: entry.inv.categoryId ?? entry.seat.categoryId,
        categoryName: entry.categoryName,
        categoryCode: entry.categoryCode,
        categoryColorHex: entry.categoryColorHex ?? '#64748b',
        seatLabel: entry.inv.seatLabelSnapshot ?? entry.seat.seatLabel,
        seatNumber: entry.inv.seatNumberSnapshot ?? entry.seat.seatNumber,
        rowLabel: entry.inv.rowLabelSnapshot ?? entry.rowLabel,
        sectionCode: entry.sectionCode,
        sectionName: entry.inv.sectionNameSnapshot ?? entry.sectionName,
        xPosition: Number(entry.inv.xPositionSnapshot ?? entry.seat.xPosition),
        yPosition: Number(entry.inv.yPositionSnapshot ?? entry.seat.yPosition),
        zPosition: Number(entry.seat.zPosition),
        rotation: Number(entry.seat.rotation),
        isAccessible: entry.inv.isAccessibleSnapshot ?? entry.seat.isAccessible,
        accessibilityType: entry.seat.accessibilityType ?? null,
        companionSeatLabel: entry.seat.companionSeatLabel ?? null,
        state: effectiveState,
        price: entry.inv.price,
        currency: entry.inv.currency,
        holdExpiresAt: isHoldUnexpired && hold ? hold.expiresAt.toISOString() : null,
        version: entry.inv.version,
        blockReason: entry.inv.blockReason ?? null,
        blockedAt: entry.inv.blockedAt ? entry.inv.blockedAt.toISOString() : null,
        activeHoldId: isHoldUnexpired && hold ? hold.id : null,
        activeHoldGroupId: isHoldUnexpired && hold ? hold.holdGroupId : null,
        activeHoldChannel: isHoldUnexpired && hold ? (hold.channel as HoldChannelValue) : null,
        activeHoldActorUserId: isHoldUnexpired && hold ? (hold.actorUserId ?? null) : null,
      };
    });

    return { map, seats: adminSeats };
  }

  private async buildSeatMap(
    showtimeId: string,
    opts: { allowNonPublicShowtime: boolean },
  ): Promise<ShowtimeSeatMapResponseDto> {
    const db = this.databaseService.getClient();

    const [showtimeJoin] = await db
      .select({
        showtime: showtimes,
        movieTitle: movies.title,
        movieSlug: movies.slug,
        durationMinutes: movies.durationMinutes,
        branchName: branches.name,
        branchTimezone: branches.timezone,
        branchStatus: branches.status,
        cinemaId: cinemas.id,
        cinemaName: cinemas.name,
        cinemaStatus: cinemas.status,
        screenName: screens.name,
        screenType: screens.screenType,
        screenWidth: screens.screenWidth,
        screenHeight: screens.screenHeight,
        screenOrientation: screens.orientation,
        screenPositionConfig: screens.screenPositionConfig,
        screenStatus: screens.status,
        layoutVersionNumber: screenLayoutVersions.versionNumber,
        layoutVersionName: screenLayoutVersions.name,
        coordinateUnit: screenLayoutVersions.coordinateUnit,
        stageWidth: screenLayoutVersions.stageWidth,
        stageDepth: screenLayoutVersions.stageDepth,
        layoutConfig: screenLayoutVersions.layoutConfig,
      })
      .from(showtimes)
      .innerJoin(movies, eq(movies.id, showtimes.movieId))
      .innerJoin(branches, eq(branches.id, showtimes.branchId))
      .innerJoin(screens, eq(screens.id, showtimes.screenId))
      .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
      .innerJoin(screenLayoutVersions, eq(screenLayoutVersions.id, showtimes.layoutVersionId))
      .where(eq(showtimes.id, showtimeId))
      .limit(1);

    if (!showtimeJoin) {
      throw new NotFoundException({
        error: InventoryErrorCode.ShowtimeNotAvailable,
        message: 'Showtime not found.',
      });
    }

    const { showtime } = showtimeJoin;
    if (!opts.allowNonPublicShowtime) {
      if (
        !['PUBLISHED', 'ACTIVE'].includes(showtime.status) ||
        showtimeJoin.branchStatus !== 'ACTIVE' ||
        showtimeJoin.cinemaStatus !== 'ACTIVE' ||
        showtimeJoin.screenStatus !== 'ACTIVE'
      ) {
        throw new NotFoundException({
          error: InventoryErrorCode.ShowtimeNotAvailable,
          message: 'Showtime is not available in the public seat map.',
        });
      }
    } else if (showtime.status === 'CANCELLED') {
      throw new ForbiddenException({
        error: InventoryErrorCode.ShowtimeNotAvailable,
        message: 'Cancelled showtime inventory cannot be used operationally.',
      });
    }

    // Ensure showtime inventory exists idempotently
    const [existingSample] = await db
      .select({ id: showtimeSeats.id })
      .from(showtimeSeats)
      .where(eq(showtimeSeats.showtimeId, showtimeId))
      .limit(1);

    if (!existingSample) {
      await db.transaction((tx) =>
        this.initializationService.initializeWithinExecutor(tx, showtimeId),
      );
    }

    const [
      timeRow,
      sectionRows,
      rowRows,
      elementRows,
      categoryRows,
      inventoryRows,
      activeHoldRows,
      refreshedShowtimeRow,
      branchSettingRows,
      platformRuleRows,
      movieMediaRows,
    ] = await Promise.all([
      db
        .execute<{ db_now: string | Date }>(sql`SELECT NOW() AS db_now`)
        .then((res) => res.rows ?? []),
      db
        .select()
        .from(seatingSections)
        .where(eq(seatingSections.layoutVersionId, showtime.layoutVersionId))
        .orderBy(asc(seatingSections.displayOrder)),
      db
        .select()
        .from(seatRows)
        .where(eq(seatRows.layoutVersionId, showtime.layoutVersionId))
        .orderBy(asc(seatRows.rowOrder)),
      db
        .select()
        .from(layoutElements)
        .where(eq(layoutElements.layoutVersionId, showtime.layoutVersionId)),
      db.select().from(seatCategories).orderBy(asc(seatCategories.displayOrder)),
      db
        .select({
          inv: showtimeSeats,
          seat: seats,
        })
        .from(showtimeSeats)
        .innerJoin(seats, eq(seats.id, showtimeSeats.seatId))
        .where(eq(showtimeSeats.showtimeId, showtimeId))
        .orderBy(asc(seats.seatNumber)),
      db
        .select()
        .from(seatHolds)
        .where(and(eq(seatHolds.showtimeId, showtimeId), isNull(seatHolds.releasedAt))),
      db
        .select({ inventoryVersion: showtimes.inventoryVersion })
        .from(showtimes)
        .where(eq(showtimes.id, showtimeId))
        .limit(1),
      db
        .select({
          defaultHoldDurationSeconds: branchSettings.defaultHoldDurationSeconds,
          maxSeatsPerBooking: branchSettings.maxSeatsPerBooking,
        })
        .from(branchSettings)
        .where(eq(branchSettings.branchId, showtime.branchId))
        .limit(1),
      db
        .select({ value: systemSettings.value })
        .from(systemSettings)
        .where(eq(systemSettings.key, 'platform.rules'))
        .limit(1),
      db
        .select({
          mediaType: movieMedia.mediaType,
          url: movieMedia.url,
          isPrimary: movieMedia.isPrimary,
        })
        .from(movieMedia)
        .where(eq(movieMedia.movieId, showtime.movieId)),
    ]);

    const bannerMedia =
      movieMediaRows.find((m) => m.mediaType === 'BANNER' || m.mediaType === 'BACKDROP') ??
      movieMediaRows.find((m) => m.mediaType === 'POSTER') ??
      null;
    const posterMedia = movieMediaRows.find((m) => m.mediaType === 'POSTER') ?? null;

    const dbNow = timeRow[0]?.db_now ? new Date(timeRow[0].db_now) : new Date();
    if (!opts.allowNonPublicShowtime) {
      const isExpired =
        showtime.endTime <= dbNow ||
        (showtime.status === 'PUBLISHED' && showtime.startTime <= dbNow);
      if (isExpired) {
        throw new NotFoundException({
          error: InventoryErrorCode.ShowtimeNotAvailable,
          message: 'This showtime has already started or expired.',
        });
      }
    }
    const categoryMap = new Map(categoryRows.map((c) => [c.id, c]));
    const sectionMap = new Map(sectionRows.map((s) => [s.id, s]));
    const rowMap = new Map(rowRows.map((r) => [r.id, r]));
    const activeHoldBySeatId = new Map(activeHoldRows.map((h) => [h.seatId, h]));

    let availableSeats = 0;
    let heldSeats = 0;
    let soldSeats = 0;
    let blockedSeats = 0;
    let unavailableSeats = 0;

    const seatsByRowId = new Map<string, ShowtimeInventorySeatDto[]>();

    for (const entry of inventoryRows) {
      const { inv, seat } = entry;
      const cat = categoryMap.get(inv.categoryId ?? seat.categoryId);
      const sec = sectionMap.get(inv.sectionId ?? seat.sectionId);
      const row = rowMap.get(inv.rowId ?? seat.rowId);
      const hold = activeHoldBySeatId.get(seat.id);

      const hasUnexpiredHold = Boolean(
        hold && hold.status === 'ACTIVE' && hold.expiresAt.getTime() > dbNow.getTime(),
      );

      let state: CanonicalSeatStateValue = this.stateMachine.normalizeState(inv.status);
      if (state === 'HELD' && !hasUnexpiredHold) {
        state = 'AVAILABLE';
      }

      if (state === 'AVAILABLE') availableSeats += 1;
      else if (state === 'HELD') heldSeats += 1;
      else if (state === 'SOLD') soldSeats += 1;
      else if (state === 'BLOCKED') blockedSeats += 1;
      else unavailableSeats += 1;

      const seatDto: ShowtimeInventorySeatDto = {
        showtimeSeatId: inv.id,
        seatId: seat.id,
        sectionId: seat.sectionId,
        rowId: seat.rowId,
        categoryId: seat.categoryId,
        categoryName: cat?.name ?? 'Standard',
        categoryCode: cat?.code ?? 'STANDARD',
        categoryColorHex: cat?.colorHex ?? '#64748b',
        seatLabel: inv.seatLabelSnapshot ?? seat.seatLabel,
        seatNumber: inv.seatNumberSnapshot ?? seat.seatNumber,
        rowLabel: inv.rowLabelSnapshot ?? row?.rowLabel ?? '',
        sectionCode: sec?.sectionCode ?? '',
        sectionName: inv.sectionNameSnapshot ?? sec?.name ?? '',
        xPosition: Number(inv.xPositionSnapshot ?? seat.xPosition),
        yPosition: Number(inv.yPositionSnapshot ?? seat.yPosition),
        zPosition: Number(seat.zPosition),
        rotation: Number(seat.rotation),
        isAccessible: inv.isAccessibleSnapshot ?? seat.isAccessible,
        accessibilityType: seat.accessibilityType ?? null,
        companionSeatLabel: seat.companionSeatLabel ?? null,
        state,
        price: inv.price,
        currency: inv.currency,
        holdExpiresAt: hasUnexpiredHold && hold ? hold.expiresAt.toISOString() : null,
        version: inv.version,
      };

      const rowList = seatsByRowId.get(seat.rowId) ?? [];
      rowList.push(seatDto);
      seatsByRowId.set(seat.rowId, rowList);
    }

    const rowsBySectionId = new Map<
      string,
      Array<ShowtimeSeatMapResponseDto['sections'][number]['rows'][number]>
    >();

    for (const r of rowRows) {
      const rowSeats = seatsByRowId.get(r.id) ?? [];
      if (rowSeats.length === 0) continue;
      const list = rowsBySectionId.get(r.sectionId) ?? [];
      list.push({
        id: r.id,
        rowLabel: r.rowLabel,
        rowOrder: r.rowOrder,
        xPosition: Number(r.xPosition),
        yPosition: Number(r.yPosition),
        elevationZ: Number(r.elevationZ),
        seatSpacing: Number(r.seatSpacing),
        rowSpacing: Number(r.rowSpacing),
        alignment: r.alignment,
        seats: rowSeats,
      });
      rowsBySectionId.set(r.sectionId, list);
    }

    const platformRuleVal = (platformRuleRows[0]?.value ?? {}) as {
      defaultHoldDurationSeconds?: number;
      maxSeatsPerBooking?: number;
    };
    const branchRule = branchSettingRows[0];
    const holdDurationSeconds = Math.min(
      1800,
      Math.max(
        60,
        Number(
          branchRule?.defaultHoldDurationSeconds ??
            platformRuleVal.defaultHoldDurationSeconds ??
            300,
        ) || 300,
      ),
    );
    const maxSeatsPerBooking = Math.min(
      20,
      Math.max(
        1,
        Number(branchRule?.maxSeatsPerBooking ?? platformRuleVal.maxSeatsPerBooking ?? 10) || 10,
      ),
    );

    const localStart = utcToBranchLocalParts(showtime.startTime, showtimeJoin.branchTimezone);
    const localEnd = utcToBranchLocalParts(showtime.endTime, showtimeJoin.branchTimezone);

    return {
      showtime: {
        id: showtime.id,
        movieId: showtime.movieId,
        movieTitle: showtimeJoin.movieTitle,
        movieSlug: showtimeJoin.movieSlug,
        moviePosterUrl: posterMedia?.url ?? null,
        movieBannerUrl: bannerMedia?.url ?? null,
        durationMinutes: showtimeJoin.durationMinutes,
        branchId: showtime.branchId,
        branchName: showtimeJoin.branchName,
        branchTimezone: showtimeJoin.branchTimezone,
        cinemaId: showtimeJoin.cinemaId,
        cinemaName: showtimeJoin.cinemaName,
        screenId: showtime.screenId,
        screenName: showtimeJoin.screenName,
        screenType: showtimeJoin.screenType,
        layoutVersionId: showtime.layoutVersionId,
        layoutVersionNumber: showtimeJoin.layoutVersionNumber,
        layoutVersionName: showtimeJoin.layoutVersionName,
        stageWidth: Number(showtimeJoin.stageWidth),
        stageDepth: Number(showtimeJoin.stageDepth),
        screenWidth: Number(showtimeJoin.screenWidth),
        screenHeight: Number(showtimeJoin.screenHeight),
        orientation: showtimeJoin.screenOrientation,
        screenPositionConfig: showtimeJoin.screenPositionConfig ?? null,
        coordinateUnit: showtimeJoin.coordinateUnit,
        layoutConfig: showtimeJoin.layoutConfig ?? null,
        maxSeatsPerBooking,
        holdDurationSeconds,
        maxHoldExtensions: 2,
        serverNow: dbNow.toISOString(),
        startTime: showtime.startTime.toISOString(),
        endTime: showtime.endTime.toISOString(),
        localDate: localStart.localDate,
        localStartTime: localStart.localTime,
        localEndTime: localEnd.localTime,
        status: showtime.status,
        inventoryVersion: refreshedShowtimeRow[0]?.inventoryVersion ?? showtime.inventoryVersion,
      },
      summary: {
        totalSeats: inventoryRows.length,
        availableSeats,
        heldSeats,
        soldSeats,
        blockedSeats,
        unavailableSeats,
      },
      categories: categoryRows
        .filter((c) => c.isActive)
        .map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          colorHex: c.colorHex ?? '#64748b',
          isSellable: c.isSellable,
        })),
      sections: sectionRows.map((s) => ({
        id: s.id,
        name: s.name,
        sectionCode: s.sectionCode,
        sectionType: s.sectionType,
        displayOrder: s.displayOrder,
        xPosition: Number(s.xPosition),
        yPosition: Number(s.yPosition),
        width: Number(s.width),
        height: Number(s.height),
        rows: rowsBySectionId.get(s.id) ?? [],
      })),
      elements: elementRows.map((el) => ({
        id: el.id,
        elementType: el.elementType,
        label: el.label,
        orientation: el.orientation,
        xPosition: Number(el.xPosition),
        yPosition: Number(el.yPosition),
        width: Number(el.width),
        height: Number(el.height),
        rotation: Number(el.rotation),
      })),
    };
  }
}
