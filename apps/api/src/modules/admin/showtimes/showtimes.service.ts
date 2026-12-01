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
  cinemas,
  count,
  desc,
  eq,
  gt,
  gte,
  inArray,
  lt,
  lte,
  movieBranches,
  movieMedia,
  movies,
  ne,
  type ScenovixDatabase,
  screenLayoutVersions,
  screens,
  seatCategories,
  showtimes,
  ticketPricingRules,
} from '@scenovix/database';
import {
  type AdminShowtimeDetailDto,
  type AdminShowtimeSummaryDto,
  branchLocalToUtcDate,
  type BranchMovieStatusValue,
  type MovieStatusValue,
  type PaginatedResponse,
  type PricingDayTypeValue,
  RoleCode,
  type ScreenAvailabilityConflictDto,
  type ShowtimeAvailabilityCheckDto,
  type ShowtimeStatusValue,
  utcToBranchLocalParts,
} from '@scenovix/shared';

import type { AuthenticatedUserContext } from '../../../common/interfaces/request-context.interface';
import { DatabaseService } from '../../../database/database.service';
import { AuditService } from '../../audit/audit.service';
import { BranchAccessService } from '../../branch-access/branch-access.service';
import { CatalogueCacheService } from '../../catalogue-cache/catalogue-cache.service';
import { InventoryInitializationService } from '../../inventory/inventory-initialization.service';
import { NotificationService } from '../../notifications/notification.service';
import { RealtimeRoomBuilder } from '../../realtime/realtime.constants';
import { RealtimeEventPublisher } from '../../realtime/realtime-event-publisher.service';
import type {
  CreateShowtimeDto,
  ListShowtimesQueryDto,
  ShowtimeAvailabilityQueryDto,
  UpdateShowtimeDto,
  UpdateShowtimeStatusDto,
} from './dto/showtimes.dto';

type DbTransaction = Parameters<Parameters<ScenovixDatabase['transaction']>[0]>[0];
type DbExecutor = ScenovixDatabase | DbTransaction;

interface AuditMeta {
  ipAddress?: string;
  userAgent?: string;
}

const ALLOWED_SHOWTIME_TRANSITIONS: Record<ShowtimeStatusValue, ShowtimeStatusValue[]> = {
  DRAFT: ['SCHEDULED', 'PUBLISHED', 'CANCELLED'],
  SCHEDULED: ['PUBLISHED', 'ACTIVE', 'COMPLETED', 'CANCELLED'],
  PUBLISHED: ['ACTIVE', 'COMPLETED', 'CANCELLED'],
  ACTIVE: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

const ELIGIBLE_MOVIE_STATUSES: MovieStatusValue[] = ['PUBLISHED', 'COMING_SOON', 'NOW_SHOWING'];
const BLOCKING_SHOWTIME_STATUSES: ShowtimeStatusValue[] = ['SCHEDULED', 'PUBLISHED', 'ACTIVE'];

@Injectable()
export class ShowtimesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
    private readonly branchAccessService: BranchAccessService,
    private readonly catalogueCache: CatalogueCacheService,
    private readonly inventoryInitializationService: InventoryInitializationService,
    private readonly realtimePublisher: RealtimeEventPublisher,
    private readonly notificationService: NotificationService,
  ) {}

  async listShowtimes(
    query: ListShowtimesQueryDto,
    actor: AuthenticatedUserContext,
  ): Promise<PaginatedResponse<AdminShowtimeSummaryDto>> {
    const db = this.databaseService.getClient();
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const offset = (page - 1) * limit;

    const scopedBranchIds = await this.resolveScopedBranchIds(actor, query.branchId);
    if (scopedBranchIds !== null && scopedBranchIds.length === 0) {
      return {
        items: [],
        meta: { page, limit, totalItems: 0, totalPages: 1 },
      };
    }

    const filters = [];
    if (scopedBranchIds !== null) {
      filters.push(inArray(showtimes.branchId, scopedBranchIds));
    }
    if (query.cinemaId) {
      filters.push(eq(screens.cinemaId, query.cinemaId));
    }
    if (query.screenId) {
      filters.push(eq(showtimes.screenId, query.screenId));
    }
    if (query.movieId) {
      filters.push(eq(showtimes.movieId, query.movieId));
    }
    if (query.status) {
      filters.push(eq(showtimes.status, query.status));
    }
    if (query.from) {
      filters.push(gte(showtimes.startTime, new Date(query.from)));
    }
    if (query.to) {
      filters.push(lte(showtimes.startTime, new Date(query.to)));
    }

    const whereClause = filters.length > 0 ? and(...filters) : undefined;
    const orderDirection =
      query.sortOrder === 'desc' ? desc(showtimes.startTime) : asc(showtimes.startTime);

    const [[totalRow], rows] = await Promise.all([
      db
        .select({ total: count() })
        .from(showtimes)
        .innerJoin(screens, eq(screens.id, showtimes.screenId))
        .where(whereClause),
      db
        .select({
          showtime: showtimes,
          movieTitle: movies.title,
          movieSlug: movies.slug,
          movieDurationMinutes: movies.durationMinutes,
          branchName: branches.name,
          branchCode: branches.code,
          branchTimezone: branches.timezone,
          cinemaId: cinemas.id,
          cinemaName: cinemas.name,
          cinemaCode: cinemas.code,
          screenName: screens.name,
          screenCode: screens.code,
          screenType: screens.screenType,
          layoutVersionNumber: screenLayoutVersions.versionNumber,
          layoutVersionName: screenLayoutVersions.name,
          layoutTotalCapacity: screenLayoutVersions.totalCapacity,
        })
        .from(showtimes)
        .innerJoin(movies, eq(movies.id, showtimes.movieId))
        .innerJoin(branches, eq(branches.id, showtimes.branchId))
        .innerJoin(screens, eq(screens.id, showtimes.screenId))
        .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
        .innerJoin(screenLayoutVersions, eq(screenLayoutVersions.id, showtimes.layoutVersionId))
        .where(whereClause)
        .orderBy(orderDirection)
        .limit(limit)
        .offset(offset),
    ]);

    const posterMap = await this.loadPosterMap(rows.map((r) => r.showtime.movieId));
    const total = Number(totalRow?.total ?? 0);

    return {
      items: rows.map((row) =>
        this.mapShowtimeSummary(row, posterMap.get(row.showtime.movieId) ?? null),
      ),
      meta: {
        page,
        limit,
        totalItems: total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getShowtimeById(
    showtimeId: string,
    actor: AuthenticatedUserContext,
  ): Promise<AdminShowtimeDetailDto> {
    const db = this.databaseService.getClient();
    const [row] = await db
      .select({
        showtime: showtimes,
        movieTitle: movies.title,
        movieSlug: movies.slug,
        movieDurationMinutes: movies.durationMinutes,
        branchName: branches.name,
        branchCode: branches.code,
        branchTimezone: branches.timezone,
        cinemaId: cinemas.id,
        cinemaName: cinemas.name,
        cinemaCode: cinemas.code,
        screenName: screens.name,
        screenCode: screens.code,
        screenType: screens.screenType,
        layoutVersionNumber: screenLayoutVersions.versionNumber,
        layoutVersionName: screenLayoutVersions.name,
        layoutTotalCapacity: screenLayoutVersions.totalCapacity,
      })
      .from(showtimes)
      .innerJoin(movies, eq(movies.id, showtimes.movieId))
      .innerJoin(branches, eq(branches.id, showtimes.branchId))
      .innerJoin(screens, eq(screens.id, showtimes.screenId))
      .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
      .innerJoin(screenLayoutVersions, eq(screenLayoutVersions.id, showtimes.layoutVersionId))
      .where(eq(showtimes.id, showtimeId))
      .limit(1);

    if (!row) {
      throw new NotFoundException('Showtime not found.');
    }

    await this.assertActorBranchReadAccess(actor, row.showtime.branchId);

    const [posterMap, pricingRuleRows] = await Promise.all([
      this.loadPosterMap([row.showtime.movieId]),
      db
        .select({
          rule: ticketPricingRules,
          categoryName: seatCategories.name,
          categoryCode: seatCategories.code,
        })
        .from(ticketPricingRules)
        .innerJoin(seatCategories, eq(seatCategories.id, ticketPricingRules.seatCategoryId))
        .where(eq(ticketPricingRules.showtimeId, showtimeId))
        .orderBy(desc(ticketPricingRules.priority), asc(seatCategories.displayOrder)),
    ]);

    const summary = this.mapShowtimeSummary(row, posterMap.get(row.showtime.movieId) ?? null);

    return {
      ...summary,
      allowedStatusTransitions: ALLOWED_SHOWTIME_TRANSITIONS[summary.status] ?? [],
      pricing: {
        basePrice: summary.basePrice,
        currency: summary.pricingCurrency,
        presetName: summary.pricingPresetName,
        rules: pricingRuleRows.map((entry) => ({
          id: entry.rule.id,
          name: entry.rule.name,
          seatCategoryId: entry.rule.seatCategoryId,
          seatCategoryName: entry.categoryName,
          seatCategoryCode: entry.categoryCode,
          basePrice: entry.rule.basePrice,
          categoryAdjustment: entry.rule.categoryAdjustment,
          dayType: entry.rule.dayType as PricingDayTypeValue,
          currency: entry.rule.currency,
          priority: entry.rule.priority,
          isActive: entry.rule.isActive,
        })),
      },
    };
  }

  async checkAvailability(
    query: ShowtimeAvailabilityQueryDto,
    actor: AuthenticatedUserContext,
  ): Promise<ShowtimeAvailabilityCheckDto> {
    await this.assertActorBranchReadAccess(actor, query.branchId);
    const db = this.databaseService.getClient();
    return this.evaluateAvailability(db, query);
  }

  async createShowtime(
    dto: CreateShowtimeDto,
    actor: AuthenticatedUserContext,
    meta: AuditMeta,
  ): Promise<AdminShowtimeDetailDto> {
    await this.assertActorBranchWriteAccess(actor, dto.branchId);

    const db = this.databaseService.getClient();

    let createdId: string;
    try {
      createdId = await db.transaction(async (tx) => {
        // Lock the target screen row for the duration of the transaction to prevent concurrent scheduling races.
        const [lockedScreen] = await tx
          .select()
          .from(screens)
          .where(eq(screens.id, dto.screenId))
          .for('update')
          .limit(1);

        if (!lockedScreen) {
          throw new NotFoundException('Screen not found.');
        }

        const check = await this.evaluateAvailability(tx, {
          movieId: dto.movieId,
          branchId: dto.branchId,
          screenId: dto.screenId,
          startTime: dto.startTime,
          localDate: dto.localDate,
          localStartTime: dto.localStartTime,
          turnaroundMinutes: dto.turnaroundMinutes,
        });

        if (!check.computedWindow) {
          throw new BadRequestException(check.reasons[0] || 'Invalid showtime schedule window.');
        }

        const startTime = new Date(check.computedWindow.startTime);
        let endTime = new Date(check.computedWindow.endTime);

        if (dto.endTime) {
          const suppliedEnd = new Date(dto.endTime);
          if (Number.isNaN(suppliedEnd.getTime())) {
            throw new BadRequestException('Invalid endTime format.');
          }
          const minRequiredEnd = new Date(
            startTime.getTime() + check.movie.durationMinutes * 60_000,
          );
          if (suppliedEnd.getTime() < minRequiredEnd.getTime()) {
            throw new BadRequestException(
              `End time must be at least movie duration (${check.movie.durationMinutes} minutes) after start time.`,
            );
          }
          endTime = suppliedEnd;
        }

        const turnaroundMinutes = check.computedWindow.turnaroundMinutes;
        const turnaroundEndsAt = new Date(endTime.getTime() + turnaroundMinutes * 60_000);

        if (!check.isAvailable) {
          if (check.conflicts.length > 0) {
            throw new ConflictException(
              `Schedule overlaps existing showtime(s) including turnaround interval: ${check.conflicts.map((c) => `${c.movieTitle} (${c.localStartTime}–${c.localTurnaroundEndsTime})`).join(', ')}`,
            );
          }
          throw new BadRequestException(check.reasons.join(' '));
        }

        let resolvedLayoutVersionId = check.publishedLayoutVersion?.id ?? null;

        if (dto.layoutVersionId) {
          const [requestedLayout] = await tx
            .select()
            .from(screenLayoutVersions)
            .where(eq(screenLayoutVersions.id, dto.layoutVersionId))
            .limit(1);

          if (!requestedLayout) {
            throw new BadRequestException('Referenced screen layout version does not exist.');
          }
          if (requestedLayout.screenId !== dto.screenId) {
            throw new BadRequestException(
              'Referenced layout version does not belong to the selected screen.',
            );
          }
          if (requestedLayout.status !== 'PUBLISHED') {
            throw new BadRequestException(
              'Showtimes must reference an immutable PUBLISHED screen layout version, never a draft or archived version.',
            );
          }
          resolvedLayoutVersionId = requestedLayout.id;
        }

        if (!resolvedLayoutVersionId) {
          throw new BadRequestException(
            'Selected screen does not have a published seat layout version.',
          );
        }

        const initialStatus = dto.status ?? 'PUBLISHED';
        const now = new Date();
        const pricingCurrency = check.branch.currency;

        const [inserted] = await tx
          .insert(showtimes)
          .values({
            movieId: dto.movieId,
            branchId: dto.branchId,
            screenId: dto.screenId,
            layoutVersionId: resolvedLayoutVersionId,
            startTime,
            endTime,
            turnaroundEndsAt,
            turnaroundMinutes,
            language: dto.language.trim(),
            subtitleLanguage: dto.subtitleLanguage?.trim() || null,
            basePrice: dto.basePrice ? Number(dto.basePrice).toFixed(2) : null,
            pricingCurrency: dto.basePrice ? pricingCurrency : null,
            pricingPresetName: dto.pricingPresetName?.trim() || null,
            notes: dto.notes?.trim() || null,
            status: initialStatus,
            publishedAt: initialStatus === 'PUBLISHED' ? now : null,
          })
          .returning({ id: showtimes.id });

        const showtimeId = inserted!.id;

        if (dto.categoryOverrides && dto.categoryOverrides.length > 0) {
          await this.replacePricingOverrides(
            tx,
            showtimeId,
            dto.branchId,
            lockedScreen.screenType,
            pricingCurrency,
            dto.pricingPresetName?.trim() || 'Showtime Category Pricing',
            dto.categoryOverrides,
          );
        }

        if (initialStatus === 'SCHEDULED' || initialStatus === 'PUBLISHED') {
          await this.inventoryInitializationService.initializeWithinExecutor(tx, showtimeId);
        }

        return showtimeId;
      });
    } catch (error) {
      if (this.isExclusionConstraintError(error)) {
        throw new ConflictException(
          'Showtime overlaps an active scheduled screening or turnaround buffer on this screen.',
        );
      }
      throw error;
    }

    const detail = await this.getShowtimeById(createdId, actor);

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: detail.branchId,
      action: detail.status === 'PUBLISHED' ? 'SHOWTIME_PUBLISHED' : 'SHOWTIME_CREATED',
      resourceType: 'showtime',
      resourceId: createdId,
      afterState: {
        movieId: detail.movieId,
        screenId: detail.screenId,
        layoutVersionId: detail.layoutVersionId,
        startTime: detail.startTime,
        endTime: detail.endTime,
        turnaroundEndsAt: detail.turnaroundEndsAt,
        status: detail.status,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    this.catalogueCache.invalidateAll();

    this.realtimePublisher.publishImmediate({
      eventType: 'showtime.created',
      aggregateType: 'SHOWTIME',
      aggregateId: createdId,
      branchId: detail.branchId,
      showtimeId: createdId,
      targetRooms: [RealtimeRoomBuilder.adminGlobal(), RealtimeRoomBuilder.branch(detail.branchId)],
      payload: {
        showtimeId: createdId,
        branchId: detail.branchId,
        movieId: detail.movieId,
        screenId: detail.screenId,
        status: detail.status,
        startTime: detail.startTime,
      },
    });

    return detail;
  }

  async updateShowtime(
    showtimeId: string,
    dto: UpdateShowtimeDto,
    actor: AuthenticatedUserContext,
    meta: AuditMeta,
  ): Promise<AdminShowtimeDetailDto> {
    const db = this.databaseService.getClient();
    const [existing] = await db
      .select()
      .from(showtimes)
      .where(eq(showtimes.id, showtimeId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Showtime not found.');
    }

    await this.assertActorBranchWriteAccess(actor, existing.branchId);

    if (existing.status === 'CANCELLED' || existing.status === 'COMPLETED') {
      throw new BadRequestException(`Cannot modify a ${existing.status.toLowerCase()} showtime.`);
    }

    const nextScreenId = dto.screenId ?? existing.screenId;
    if (nextScreenId !== existing.screenId) {
      throw new BadRequestException(
        'Changing screen requires creating a new showtime so its immutable layout version snapshot stays consistent.',
      );
    }

    try {
      await db.transaction(async (tx) => {
        const [lockedScreen] = await tx
          .select()
          .from(screens)
          .where(eq(screens.id, existing.screenId))
          .for('update')
          .limit(1);

        if (!lockedScreen) {
          throw new NotFoundException('Screen not found.');
        }

        const hasScheduleChange =
          dto.startTime !== undefined ||
          dto.localDate !== undefined ||
          dto.localStartTime !== undefined ||
          dto.turnaroundMinutes !== undefined;

        let nextStartTime = existing.startTime;
        let nextEndTime = existing.endTime;
        let nextTurnaroundMinutes = dto.turnaroundMinutes ?? existing.turnaroundMinutes;
        let nextTurnaroundEndsAt = existing.turnaroundEndsAt;

        if (hasScheduleChange) {
          const check = await this.evaluateAvailability(tx, {
            movieId: existing.movieId,
            branchId: existing.branchId,
            screenId: existing.screenId,
            startTime:
              dto.startTime ??
              (!dto.localDate && !dto.localStartTime
                ? existing.startTime.toISOString()
                : undefined),
            localDate: dto.localDate,
            localStartTime: dto.localStartTime,
            turnaroundMinutes: nextTurnaroundMinutes,
            excludeShowtimeId: showtimeId,
          });

          if (!check.computedWindow) {
            throw new BadRequestException(check.reasons[0] || 'Invalid schedule window.');
          }
          if (!check.isAvailable) {
            if (check.conflicts.length > 0) {
              throw new ConflictException(
                `Updated schedule conflicts with: ${check.conflicts.map((c) => `${c.movieTitle} (${c.localStartTime}–${c.localTurnaroundEndsTime})`).join(', ')}`,
              );
            }
            throw new BadRequestException(check.reasons.join(' '));
          }

          nextStartTime = new Date(check.computedWindow.startTime);
          nextEndTime = new Date(check.computedWindow.endTime);

          if (dto.endTime) {
            const suppliedEnd = new Date(dto.endTime);
            const minEnd = new Date(nextStartTime.getTime() + check.movie.durationMinutes * 60_000);
            if (Number.isNaN(suppliedEnd.getTime()) || suppliedEnd.getTime() < minEnd.getTime()) {
              throw new BadRequestException(
                'End time must be valid and at least movie duration after start time.',
              );
            }
            nextEndTime = suppliedEnd;
          }

          nextTurnaroundMinutes = check.computedWindow.turnaroundMinutes;
          nextTurnaroundEndsAt = new Date(nextEndTime.getTime() + nextTurnaroundMinutes * 60_000);
        }

        const [branchRow] = await tx
          .select({ currency: branches.currency })
          .from(branches)
          .where(eq(branches.id, existing.branchId))
          .limit(1);

        await tx
          .update(showtimes)
          .set({
            startTime: nextStartTime,
            endTime: nextEndTime,
            turnaroundEndsAt: nextTurnaroundEndsAt,
            turnaroundMinutes: nextTurnaroundMinutes,
            language: dto.language !== undefined ? dto.language.trim() : existing.language,
            subtitleLanguage:
              dto.subtitleLanguage !== undefined
                ? dto.subtitleLanguage.trim() || null
                : existing.subtitleLanguage,
            basePrice:
              dto.basePrice !== undefined
                ? dto.basePrice
                  ? Number(dto.basePrice).toFixed(2)
                  : null
                : existing.basePrice,
            pricingCurrency:
              dto.basePrice !== undefined
                ? dto.basePrice
                  ? (branchRow?.currency ?? existing.pricingCurrency ?? 'USD')
                  : null
                : existing.pricingCurrency,
            pricingPresetName:
              dto.pricingPresetName !== undefined
                ? dto.pricingPresetName.trim() || null
                : existing.pricingPresetName,
            notes: dto.notes !== undefined ? dto.notes.trim() || null : existing.notes,
          })
          .where(eq(showtimes.id, showtimeId));

        if (dto.categoryOverrides !== undefined) {
          await this.replacePricingOverrides(
            tx,
            showtimeId,
            existing.branchId,
            lockedScreen.screenType,
            branchRow?.currency ?? existing.pricingCurrency ?? 'USD',
            dto.pricingPresetName?.trim() ||
              existing.pricingPresetName ||
              'Showtime Category Pricing',
            dto.categoryOverrides,
          );
        }
      });
    } catch (error) {
      if (this.isExclusionConstraintError(error)) {
        throw new ConflictException(
          'Updated schedule overlaps an active screening or turnaround buffer on this screen.',
        );
      }
      throw error;
    }

    const updated = await this.getShowtimeById(showtimeId, actor);

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: updated.branchId,
      action: 'SHOWTIME_UPDATED',
      resourceType: 'showtime',
      resourceId: showtimeId,
      beforeState: {
        startTime: existing.startTime.toISOString(),
        endTime: existing.endTime.toISOString(),
        basePrice: existing.basePrice,
      },
      afterState: {
        startTime: updated.startTime,
        endTime: updated.endTime,
        basePrice: updated.basePrice,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    this.catalogueCache.invalidateAll();

    this.realtimePublisher.publishImmediate({
      eventType: 'showtime.updated',
      aggregateType: 'SHOWTIME',
      aggregateId: showtimeId,
      branchId: updated.branchId,
      showtimeId,
      targetRooms: [
        RealtimeRoomBuilder.adminGlobal(),
        RealtimeRoomBuilder.branch(updated.branchId),
        RealtimeRoomBuilder.showtime(showtimeId),
      ],
      payload: {
        showtimeId,
        branchId: updated.branchId,
        movieId: updated.movieId,
        screenId: updated.screenId,
        status: updated.status,
        startTime: updated.startTime,
      },
    });

    return updated;
  }

  async updateShowtimeStatus(
    showtimeId: string,
    dto: UpdateShowtimeStatusDto,
    actor: AuthenticatedUserContext,
    meta: AuditMeta,
  ): Promise<AdminShowtimeDetailDto> {
    const db = this.databaseService.getClient();
    const [existing] = await db
      .select()
      .from(showtimes)
      .where(eq(showtimes.id, showtimeId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Showtime not found.');
    }

    await this.assertActorBranchWriteAccess(actor, existing.branchId);

    const currentStatus = existing.status as ShowtimeStatusValue;
    if (dto.status === currentStatus) {
      return this.getShowtimeById(showtimeId, actor);
    }

    const allowed = ALLOWED_SHOWTIME_TRANSITIONS[currentStatus] ?? [];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid showtime status transition from ${currentStatus} to ${dto.status}.`,
      );
    }

    const now = new Date();
    await db.transaction(async (tx) => {
      await tx
        .update(showtimes)
        .set({
          status: dto.status,
          publishedAt:
            dto.status === 'PUBLISHED' ? (existing.publishedAt ?? now) : existing.publishedAt,
          cancelledAt: dto.status === 'CANCELLED' ? now : existing.cancelledAt,
          cancellationReason:
            dto.status === 'CANCELLED'
              ? dto.cancellationReason?.trim() || 'Cancelled by administrator'
              : existing.cancellationReason,
        })
        .where(eq(showtimes.id, showtimeId));

      if (['SCHEDULED', 'PUBLISHED', 'ACTIVE'].includes(dto.status)) {
        await this.inventoryInitializationService.initializeWithinExecutor(tx, showtimeId);
      }
    });

    const updated = await this.getShowtimeById(showtimeId, actor);

    const action =
      dto.status === 'CANCELLED'
        ? 'SHOWTIME_CANCELLED'
        : dto.status === 'PUBLISHED'
          ? 'SHOWTIME_PUBLISHED'
          : 'SHOWTIME_STATUS_UPDATED';

    await this.auditService.record({
      actorUserId: actor.id,
      branchId: updated.branchId,
      action,
      resourceType: 'showtime',
      resourceId: showtimeId,
      beforeState: { status: currentStatus },
      afterState: {
        status: dto.status,
        cancellationReason: updated.cancellationReason,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    this.catalogueCache.invalidateAll();

    this.realtimePublisher.publishImmediate({
      eventType: dto.status === 'CANCELLED' ? 'showtime.cancelled' : 'showtime.updated',
      aggregateType: 'SHOWTIME',
      aggregateId: showtimeId,
      branchId: updated.branchId,
      showtimeId,
      targetRooms: [
        RealtimeRoomBuilder.adminGlobal(),
        RealtimeRoomBuilder.branch(updated.branchId),
        RealtimeRoomBuilder.showtime(showtimeId),
      ],
      payload: {
        showtimeId,
        branchId: updated.branchId,
        movieId: updated.movieId,
        previousStatus: currentStatus,
        status: dto.status,
        cancellationReason: updated.cancellationReason,
      },
    });

    if (dto.status === 'CANCELLED') {
      const affectedBookings = await db
        .select({
          bookingId: bookings.id,
          bookingReference: bookings.bookingReference,
          customerId: bookings.customerId,
        })
        .from(bookings)
        .where(and(eq(bookings.showtimeId, showtimeId), eq(bookings.status, 'CONFIRMED')));

      for (const affected of affectedBookings) {
        if (!affected.customerId) continue;
        await this.notificationService.dispatchNotification({
          userId: affected.customerId,
          branchId: updated.branchId,
          category: 'SHOWTIME',
          type: 'SHOWTIME_CANCELLED',
          title: `Showtime cancelled for ${updated.movieTitle}`,
          message:
            updated.cancellationReason ||
            `Your booking ${affected.bookingReference} was affected by a showtime cancellation.`,
          relatedEntityType: 'SHOWTIME',
          relatedEntityId: showtimeId,
          payload: {
            showtimeId,
            bookingId: affected.bookingId,
            bookingReference: affected.bookingReference,
            cancellationReason: updated.cancellationReason,
          },
          idempotencyKey: `showtime-cancelled:${showtimeId}:${affected.bookingId}`,
        });
      }
    }

    return updated;
  }

  private async evaluateAvailability(
    executor: DbExecutor,
    params: ShowtimeAvailabilityQueryDto,
  ): Promise<ShowtimeAvailabilityCheckDto> {
    const [movie] = await executor
      .select()
      .from(movies)
      .where(eq(movies.id, params.movieId))
      .limit(1);
    if (!movie) {
      throw new NotFoundException('Movie not found.');
    }

    const [branch] = await executor
      .select()
      .from(branches)
      .where(eq(branches.id, params.branchId))
      .limit(1);
    if (!branch) {
      throw new NotFoundException('Branch not found.');
    }

    const [screen] = await executor
      .select()
      .from(screens)
      .where(eq(screens.id, params.screenId))
      .limit(1);
    if (!screen) {
      throw new NotFoundException('Screen not found.');
    }

    if (screen.branchId !== branch.id) {
      throw new BadRequestException('Selected screen does not belong to the selected branch.');
    }

    const [cinema] = await executor
      .select()
      .from(cinemas)
      .where(eq(cinemas.id, screen.cinemaId))
      .limit(1);
    if (!cinema) {
      throw new NotFoundException('Parent cinema not found for screen.');
    }

    const [movieBranch] = await executor
      .select()
      .from(movieBranches)
      .where(and(eq(movieBranches.movieId, movie.id), eq(movieBranches.branchId, branch.id)))
      .limit(1);

    const [publishedLayout] = await executor
      .select()
      .from(screenLayoutVersions)
      .where(
        and(
          eq(screenLayoutVersions.screenId, screen.id),
          eq(screenLayoutVersions.status, 'PUBLISHED'),
          eq(screenLayoutVersions.isCurrentPublished, true),
        ),
      )
      .limit(1);

    const reasons: string[] = [];

    if (branch.status !== 'ACTIVE') {
      reasons.push(`Branch ${branch.name} is ${branch.status} and cannot host new showtimes.`);
    }
    if (cinema.status !== 'ACTIVE') {
      reasons.push(`Cinema ${cinema.name} is ${cinema.status} and cannot host new showtimes.`);
    }
    if (screen.status !== 'ACTIVE') {
      reasons.push(`Screen ${screen.name} is ${screen.status} and cannot host new showtimes.`);
    }
    if (!ELIGIBLE_MOVIE_STATUSES.includes(movie.status as MovieStatusValue)) {
      reasons.push(
        `Movie "${movie.title}" has status ${movie.status} and must be published before scheduling.`,
      );
    }

    const isMovieAssigned = Boolean(
      movieBranch && movieBranch.isAvailable && movieBranch.branchStatus === 'PUBLISHED',
    );
    if (!isMovieAssigned) {
      reasons.push(`Movie "${movie.title}" is not actively assigned to branch ${branch.name}.`);
    }

    if (!publishedLayout) {
      reasons.push(`Screen ${screen.name} does not have a published seat layout version.`);
    }

    let resolvedStart: Date | null = null;
    if (params.startTime) {
      const parsed = new Date(params.startTime);
      if (Number.isNaN(parsed.getTime())) {
        reasons.push('Provided startTime is not a valid ISO-8601 timestamp.');
      } else {
        resolvedStart = parsed;
      }
    } else if (params.localDate && params.localStartTime) {
      try {
        resolvedStart = branchLocalToUtcDate(
          params.localDate,
          params.localStartTime,
          branch.timezone,
        );
      } catch (err) {
        reasons.push(err instanceof Error ? err.message : 'Invalid local date or time.');
      }
    }

    const turnaroundMinutes = params.turnaroundMinutes ?? screen.defaultTurnaroundMinutes;
    let computedWindow: ShowtimeAvailabilityCheckDto['computedWindow'] = null;
    let conflicts: ScreenAvailabilityConflictDto[] = [];

    if (resolvedStart) {
      const endTime = new Date(resolvedStart.getTime() + movie.durationMinutes * 60_000);
      const turnaroundEndsAt = new Date(endTime.getTime() + turnaroundMinutes * 60_000);

      if (
        movieBranch?.availableFrom &&
        resolvedStart.getTime() < movieBranch.availableFrom.getTime()
      ) {
        reasons.push(
          `Showtime start precedes branch availability start (${movieBranch.availableFrom.toISOString()}).`,
        );
      }
      if (movieBranch?.availableUntil && endTime.getTime() > movieBranch.availableUntil.getTime()) {
        reasons.push(
          `Showtime end exceeds branch availability end (${movieBranch.availableUntil.toISOString()}).`,
        );
      }

      const localStart = utcToBranchLocalParts(resolvedStart, branch.timezone);
      const localEnd = utcToBranchLocalParts(endTime, branch.timezone);

      computedWindow = {
        startTime: resolvedStart.toISOString(),
        endTime: endTime.toISOString(),
        turnaroundEndsAt: turnaroundEndsAt.toISOString(),
        turnaroundMinutes,
        localDate: localStart.localDate,
        localStartTime: localStart.localTime,
        localEndTime: localEnd.localTime,
      };

      const overlapFilters = [
        eq(showtimes.screenId, screen.id),
        inArray(showtimes.status, BLOCKING_SHOWTIME_STATUSES),
        lt(showtimes.startTime, turnaroundEndsAt),
        gt(showtimes.turnaroundEndsAt, resolvedStart),
      ];
      if (params.excludeShowtimeId) {
        overlapFilters.push(ne(showtimes.id, params.excludeShowtimeId));
      }

      const conflictingRows = await executor
        .select({
          showtime: showtimes,
          movieTitle: movies.title,
        })
        .from(showtimes)
        .innerJoin(movies, eq(movies.id, showtimes.movieId))
        .where(and(...overlapFilters))
        .orderBy(asc(showtimes.startTime));

      conflicts = conflictingRows.map((row) => {
        const conflictStart = utcToBranchLocalParts(row.showtime.startTime, branch.timezone);
        const conflictTurnaround = utcToBranchLocalParts(
          row.showtime.turnaroundEndsAt,
          branch.timezone,
        );
        return {
          showtimeId: row.showtime.id,
          movieTitle: row.movieTitle,
          startTime: row.showtime.startTime.toISOString(),
          endTime: row.showtime.endTime.toISOString(),
          turnaroundEndsAt: row.showtime.turnaroundEndsAt.toISOString(),
          localStartTime: conflictStart.localTime,
          localTurnaroundEndsTime: conflictTurnaround.localTime,
          status: row.showtime.status as ShowtimeStatusValue,
        };
      });

      if (conflicts.length > 0) {
        reasons.push(
          `${conflicts.length} conflicting showtime(s) overlap this window or turnaround buffer.`,
        );
      }
    }

    return {
      isAvailable: reasons.length === 0 && Boolean(computedWindow),
      reasons,
      movie: {
        id: movie.id,
        title: movie.title,
        durationMinutes: movie.durationMinutes,
        status: movie.status as MovieStatusValue,
      },
      branch: {
        id: branch.id,
        name: branch.name,
        timezone: branch.timezone,
        currency: branch.currency,
        status: branch.status,
        movieAssigned: isMovieAssigned,
        branchMovieStatus: (movieBranch?.branchStatus as BranchMovieStatusValue) ?? null,
      },
      cinema: {
        id: cinema.id,
        name: cinema.name,
        status: cinema.status,
      },
      screen: {
        id: screen.id,
        name: screen.name,
        status: screen.status,
        defaultTurnaroundMinutes: screen.defaultTurnaroundMinutes,
      },
      publishedLayoutVersion: publishedLayout
        ? {
            id: publishedLayout.id,
            versionNumber: publishedLayout.versionNumber,
            name: publishedLayout.name,
            totalCapacity: publishedLayout.totalCapacity,
            publishedAt: publishedLayout.publishedAt
              ? publishedLayout.publishedAt.toISOString()
              : null,
          }
        : null,
      computedWindow,
      conflicts,
    };
  }

  private async replacePricingOverrides(
    executor: DbExecutor,
    showtimeId: string,
    branchId: string,
    screenType: typeof screens.$inferSelect.screenType,
    currency: string,
    presetName: string,
    overrides: Array<{
      seatCategoryId: string;
      basePrice: string;
      categoryAdjustment?: string;
      dayType?: PricingDayTypeValue;
    }>,
  ): Promise<void> {
    await executor.delete(ticketPricingRules).where(eq(ticketPricingRules.showtimeId, showtimeId));

    if (overrides.length === 0) {
      return;
    }

    const categoryIds = Array.from(new Set(overrides.map((o) => o.seatCategoryId)));
    const foundCategories = await executor
      .select({ id: seatCategories.id })
      .from(seatCategories)
      .where(inArray(seatCategories.id, categoryIds));
    if (foundCategories.length !== categoryIds.length) {
      throw new BadRequestException('One or more referenced seat categories do not exist.');
    }

    await executor.insert(ticketPricingRules).values(
      overrides.map((item) => ({
        name: presetName,
        branchId,
        screenType,
        showtimeId,
        seatCategoryId: item.seatCategoryId,
        basePrice: Number(item.basePrice).toFixed(2),
        categoryAdjustment: Number(item.categoryAdjustment ?? 0).toFixed(2),
        dayType: item.dayType ?? 'ALL',
        currency,
        priority: 100,
        isActive: true,
      })),
    );
  }

  private async resolveScopedBranchIds(
    actor: AuthenticatedUserContext,
    requestedBranchId?: string,
  ): Promise<string[] | null> {
    if (actor.roles.includes(RoleCode.SuperAdmin)) {
      return requestedBranchId ? [requestedBranchId] : null;
    }

    const db = this.databaseService.getClient();
    const assignments = await db
      .select({ branchId: branchEmployees.branchId })
      .from(branchEmployees)
      .where(
        and(eq(branchEmployees.userId, actor.id), eq(branchEmployees.employeeStatus, 'ACTIVE')),
      );

    const allowedBranchIds = assignments.map((a) => a.branchId);
    if (requestedBranchId) {
      if (!allowedBranchIds.includes(requestedBranchId)) {
        throw new ForbiddenException('You are not authorized to access showtimes for this branch.');
      }
      return [requestedBranchId];
    }

    return allowedBranchIds;
  }

  private async assertActorBranchReadAccess(
    actor: AuthenticatedUserContext,
    branchId: string,
  ): Promise<void> {
    if (actor.roles.includes(RoleCode.SuperAdmin)) {
      return;
    }
    const allowed = await this.branchAccessService.verifyUserBranchAccess(actor.id, branchId);
    if (!allowed) {
      throw new ForbiddenException('You are not authorized to access showtimes for this branch.');
    }
  }

  private async assertActorBranchWriteAccess(
    actor: AuthenticatedUserContext,
    branchId: string,
  ): Promise<void> {
    if (actor.roles.includes(RoleCode.SuperAdmin)) {
      return;
    }
    const allowed = await this.branchAccessService.verifyUserBranchAccess(actor.id, branchId);
    if (!allowed) {
      throw new ForbiddenException('You are not authorized to manage showtimes for this branch.');
    }
  }

  private async loadPosterMap(movieIds: string[]): Promise<Map<string, string>> {
    if (movieIds.length === 0) {
      return new Map();
    }
    const db = this.databaseService.getClient();
    const uniqueMovieIds = Array.from(new Set(movieIds));
    const rows = await db
      .select()
      .from(movieMedia)
      .where(and(inArray(movieMedia.movieId, uniqueMovieIds), eq(movieMedia.mediaType, 'POSTER')))
      .orderBy(desc(movieMedia.isPrimary), asc(movieMedia.displayOrder));

    const map = new Map<string, string>();
    for (const row of rows) {
      if (!map.has(row.movieId)) {
        map.set(row.movieId, row.url);
      }
    }
    return map;
  }

  private mapShowtimeSummary(
    row: {
      showtime: typeof showtimes.$inferSelect;
      movieTitle: string;
      movieSlug: string;
      movieDurationMinutes: number;
      branchName: string;
      branchCode: string;
      branchTimezone: string;
      cinemaId: string;
      cinemaName: string;
      cinemaCode: string;
      screenName: string;
      screenCode: string | null;
      screenType: string;
      layoutVersionNumber: number;
      layoutVersionName: string;
      layoutTotalCapacity: number;
    },
    posterUrl: string | null,
  ): AdminShowtimeSummaryDto {
    const localStart = utcToBranchLocalParts(row.showtime.startTime, row.branchTimezone);
    const localEnd = utcToBranchLocalParts(row.showtime.endTime, row.branchTimezone);
    const localTurnaround = utcToBranchLocalParts(
      row.showtime.turnaroundEndsAt,
      row.branchTimezone,
    );

    return {
      id: row.showtime.id,
      movieId: row.showtime.movieId,
      movieTitle: row.movieTitle,
      movieSlug: row.movieSlug,
      movieDurationMinutes: row.movieDurationMinutes,
      moviePosterUrl: posterUrl,
      branchId: row.showtime.branchId,
      branchName: row.branchName,
      branchCode: row.branchCode,
      branchTimezone: row.branchTimezone,
      cinemaId: row.cinemaId,
      cinemaName: row.cinemaName,
      cinemaCode: row.cinemaCode,
      screenId: row.showtime.screenId,
      screenName: row.screenName,
      screenCode: row.screenCode,
      screenType: row.screenType,
      layoutVersionId: row.showtime.layoutVersionId,
      layoutVersionNumber: row.layoutVersionNumber,
      layoutVersionName: row.layoutVersionName,
      layoutTotalCapacity: row.layoutTotalCapacity,
      startTime: row.showtime.startTime.toISOString(),
      endTime: row.showtime.endTime.toISOString(),
      turnaroundEndsAt: row.showtime.turnaroundEndsAt.toISOString(),
      turnaroundMinutes: row.showtime.turnaroundMinutes,
      localDate: localStart.localDate,
      localStartTime: localStart.localTime,
      localEndTime: localEnd.localTime,
      localTurnaroundEndsTime: localTurnaround.localTime,
      language: row.showtime.language,
      subtitleLanguage: row.showtime.subtitleLanguage ?? null,
      basePrice: row.showtime.basePrice ?? null,
      pricingCurrency: row.showtime.pricingCurrency ?? null,
      pricingPresetName: row.showtime.pricingPresetName ?? null,
      status: row.showtime.status as ShowtimeStatusValue,
      publishedAt: row.showtime.publishedAt ? row.showtime.publishedAt.toISOString() : null,
      cancelledAt: row.showtime.cancelledAt ? row.showtime.cancelledAt.toISOString() : null,
      cancellationReason: row.showtime.cancellationReason ?? null,
      notes: row.showtime.notes ?? null,
      createdAt: row.showtime.createdAt.toISOString(),
      updatedAt: row.showtime.updatedAt.toISOString(),
    };
  }

  private isExclusionConstraintError(error: unknown): boolean {
    if (!error || typeof error !== 'object') {
      return false;
    }
    const errObj = error as { code?: string; cause?: { code?: string }; message?: string };
    return (
      errObj.code === '23P01' ||
      errObj.cause?.code === '23P01' ||
      (typeof errObj.message === 'string' &&
        errObj.message.includes('showtimes_no_screen_overlap_excl'))
    );
  }
}
