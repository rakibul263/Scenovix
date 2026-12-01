import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  branches,
  cinemas,
  count,
  desc,
  eq,
  ilike,
  inArray,
  layoutElements,
  ne,
  or,
  screenLayoutVersions,
  screens,
  seatCategories,
  seats,
  showtimes,
  sql,
} from '@scenovix/database';
import type {
  AdminScreenDetailDto,
  AdminScreenSummaryDto,
  LayoutCapacitySummaryDto,
  LayoutVersionStatusValue,
  PaginatedResponse,
  ScreenLayoutVersionSummaryDto,
  ScreenOrientationValue,
  ScreenStatusValue,
  ScreenTypeValue,
} from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { AuditService } from '../../audit/audit.service';
import {
  CreateScreenDto,
  ListScreensQueryDto,
  UpdateScreenDto,
  UpdateScreenStatusDto,
} from './dto/screens.dto';

function toVersionSummary(
  row: typeof screenLayoutVersions.$inferSelect,
): ScreenLayoutVersionSummaryDto {
  return {
    id: row.id,
    screenId: row.screenId,
    versionNumber: row.versionNumber,
    name: row.name,
    status: row.status as LayoutVersionStatusValue,
    isCurrentPublished: row.isCurrentPublished,
    sourceVersionId: row.sourceVersionId,
    lockVersion: row.lockVersion,
    totalCapacity: row.totalCapacity,
    notes: row.notes,
    createdBy: row.createdBy,
    publishedBy: row.publishedBy,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class ScreensService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
  ) {}

  async computeCapacitySummaryForVersion(
    layoutVersionId: string,
  ): Promise<LayoutCapacitySummaryDto> {
    const db = this.databaseService.getClient();

    const [seatRows, elementCountRow] = await Promise.all([
      db
        .select({
          categoryId: seats.categoryId,
          code: seatCategories.code,
          name: seatCategories.name,
          colorHex: seatCategories.colorHex,
          status: seats.status,
          isSellable: seats.isSellable,
          isAccessible: seats.isAccessible,
        })
        .from(seats)
        .innerJoin(seatCategories, eq(seatCategories.id, seats.categoryId))
        .where(eq(seats.layoutVersionId, layoutVersionId)),
      db
        .select({ total: count() })
        .from(layoutElements)
        .where(eq(layoutElements.layoutVersionId, layoutVersionId)),
    ]);

    let totalSellableSeats = 0;
    let totalPhysicalSeats = 0;
    let activeSeats = 0;
    let blockedSeats = 0;
    let accessibleSeats = 0;
    let nonSellableSeats = 0;

    const categoryAgg = new Map<
      string,
      {
        categoryId: string;
        code: string;
        name: string;
        colorHex: string | null;
        sellableCount: number;
        totalCount: number;
        accessibleCount: number;
      }
    >();

    for (const seat of seatRows) {
      if (seat.status === 'REMOVED') {
        continue;
      }
      totalPhysicalSeats += 1;

      if (seat.status === 'ACTIVE') {
        activeSeats += 1;
      } else if (seat.status === 'BLOCKED') {
        blockedSeats += 1;
      }

      if (seat.isAccessible) {
        accessibleSeats += 1;
      }

      const sellable = seat.status === 'ACTIVE' && seat.isSellable;
      if (sellable) {
        totalSellableSeats += 1;
      } else {
        nonSellableSeats += 1;
      }

      const existingCat = categoryAgg.get(seat.categoryId) ?? {
        categoryId: seat.categoryId,
        code: seat.code,
        name: seat.name,
        colorHex: seat.colorHex,
        sellableCount: 0,
        totalCount: 0,
        accessibleCount: 0,
      };
      existingCat.totalCount += 1;
      if (sellable) {
        existingCat.sellableCount += 1;
      }
      if (seat.isAccessible) {
        existingCat.accessibleCount += 1;
      }
      categoryAgg.set(seat.categoryId, existingCat);
    }

    return {
      totalSellableSeats,
      totalPhysicalSeats,
      activeSeats,
      blockedSeats,
      accessibleSeats,
      nonSellableSeats,
      aisleAndElementCount: Number(elementCountRow[0]?.total ?? 0),
      byCategory: Array.from(categoryAgg.values()),
    };
  }

  async listScreens(query: ListScreensQueryDto): Promise<PaginatedResponse<AdminScreenSummaryDto>> {
    const db = this.databaseService.getClient();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const offset = (page - 1) * limit;

    const conditions = [];
    if (query.branchId) {
      conditions.push(eq(screens.branchId, query.branchId));
    }
    if (query.cinemaId) {
      conditions.push(eq(screens.cinemaId, query.cinemaId));
    }
    if (query.screenType) {
      conditions.push(eq(screens.screenType, query.screenType));
    }
    if (query.status) {
      conditions.push(eq(screens.status, query.status));
    }
    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      conditions.push(or(ilike(screens.name, term), ilike(screens.code, term))!);
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const [totalRow] = await db.select({ total: count() }).from(screens).where(whereClause);
    const totalItems = Number(totalRow?.total ?? 0);

    const orderColumn =
      query.sortBy === 'name'
        ? screens.name
        : query.sortBy === 'screenNumber'
          ? screens.screenNumber
          : query.sortBy === 'screenType'
            ? screens.screenType
            : query.sortBy === 'status'
              ? screens.status
              : screens.createdAt;
    const orderDirection = query.sortOrder === 'asc' ? asc(orderColumn) : desc(orderColumn);

    const rows = await db
      .select({
        id: screens.id,
        branchId: screens.branchId,
        branchName: branches.name,
        branchCode: branches.code,
        cinemaId: screens.cinemaId,
        cinemaName: cinemas.name,
        cinemaCode: cinemas.code,
        name: screens.name,
        code: screens.code,
        screenNumber: screens.screenNumber,
        screenType: screens.screenType,
        customTypeLabel: screens.customTypeLabel,
        description: screens.description,
        orientation: screens.orientation,
        screenWidth: screens.screenWidth,
        screenHeight: screens.screenHeight,
        defaultTurnaroundMinutes: screens.defaultTurnaroundMinutes,
        status: screens.status,
        createdAt: screens.createdAt,
        updatedAt: screens.updatedAt,
      })
      .from(screens)
      .innerJoin(branches, eq(branches.id, screens.branchId))
      .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
      .where(whereClause)
      .orderBy(orderDirection)
      .limit(limit)
      .offset(offset);

    if (rows.length === 0) {
      return {
        items: [],
        meta: {
          page,
          limit,
          totalItems,
          totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / limit),
        },
      };
    }

    const screenIds = rows.map((r) => r.id);

    const [seatCountRows, layoutVersions] = await Promise.all([
      db
        .select({
          screenId: screenLayoutVersions.screenId,
          capacity: count(),
        })
        .from(seats)
        .innerJoin(screenLayoutVersions, eq(screenLayoutVersions.id, seats.layoutVersionId))
        .where(
          and(
            inArray(screenLayoutVersions.screenId, screenIds),
            eq(screenLayoutVersions.isCurrentPublished, true),
            eq(seats.status, 'ACTIVE'),
            eq(seats.isSellable, true),
          ),
        )
        .groupBy(screenLayoutVersions.screenId),
      db
        .select({
          screenId: screenLayoutVersions.screenId,
          versionNumber: screenLayoutVersions.versionNumber,
          status: screenLayoutVersions.status,
          isCurrentPublished: screenLayoutVersions.isCurrentPublished,
        })
        .from(screenLayoutVersions)
        .where(inArray(screenLayoutVersions.screenId, screenIds)),
    ]);

    const capMap = new Map(seatCountRows.map((r) => [r.screenId, Number(r.capacity)]));
    const pubVerMap = new Map<string, number>();
    const draftSet = new Set<string>();
    for (const v of layoutVersions) {
      if (v.isCurrentPublished) {
        pubVerMap.set(v.screenId, v.versionNumber);
      }
      if (v.status === 'DRAFT') {
        draftSet.add(v.screenId);
      }
    }

    const items: AdminScreenSummaryDto[] = rows.map((row) => ({
      id: row.id,
      branchId: row.branchId,
      branchName: row.branchName,
      branchCode: row.branchCode,
      cinemaId: row.cinemaId,
      cinemaName: row.cinemaName,
      cinemaCode: row.cinemaCode,
      name: row.name,
      code: row.code,
      screenNumber: row.screenNumber,
      screenType: row.screenType as ScreenTypeValue,
      customTypeLabel: row.customTypeLabel,
      description: row.description,
      orientation: row.orientation as ScreenOrientationValue,
      screenWidth: row.screenWidth,
      screenHeight: row.screenHeight,
      defaultTurnaroundMinutes: row.defaultTurnaroundMinutes,
      status: row.status as ScreenStatusValue,
      totalCapacity: capMap.get(row.id) ?? 0,
      publishedVersionNumber: pubVerMap.get(row.id) ?? null,
      hasDraft: draftSet.has(row.id),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));

    return {
      items,
      meta: {
        page,
        limit,
        totalItems,
        totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / limit),
      },
    };
  }

  async createScreen(
    dto: CreateScreenDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminScreenDetailDto> {
    const db = this.databaseService.getClient();
    const normalizedCode = dto.code.trim().toUpperCase();
    const normalizedName = dto.name.trim();

    const [cinema] = await db
      .select({
        id: cinemas.id,
        branchId: cinemas.branchId,
        name: cinemas.name,
        status: cinemas.status,
      })
      .from(cinemas)
      .where(eq(cinemas.id, dto.cinemaId))
      .limit(1);

    if (!cinema) {
      throw new NotFoundException('Selected cinema was not found.');
    }

    // Strict ownership verification: do not trust mismatched branchId from client
    if (cinema.branchId !== dto.branchId) {
      throw new BadRequestException('Selected cinema does not belong to the specified branch.');
    }

    if (cinema.status === 'ARCHIVED') {
      throw new BadRequestException('Cannot add a screen to an archived cinema.');
    }

    const [codeConflict] = await db
      .select({ id: screens.id })
      .from(screens)
      .where(
        and(eq(screens.cinemaId, dto.cinemaId), sql`upper(${screens.code}) = ${normalizedCode}`),
      )
      .limit(1);
    if (codeConflict) {
      throw new ConflictException(
        `Screen code "${normalizedCode}" already exists in cinema ${cinema.name}.`,
      );
    }

    let resolvedScreenNumber = dto.screenNumber;
    if (!resolvedScreenNumber) {
      const [maxRow] = await db
        .select({
          maxNum: sql<number>`COALESCE(MAX(${screens.screenNumber}), 0)`,
        })
        .from(screens)
        .where(eq(screens.cinemaId, dto.cinemaId));
      resolvedScreenNumber = Number(maxRow?.maxNum ?? 0) + 1;
    } else {
      const [numberConflict] = await db
        .select({ id: screens.id })
        .from(screens)
        .where(
          and(eq(screens.cinemaId, dto.cinemaId), eq(screens.screenNumber, resolvedScreenNumber)),
        )
        .limit(1);
      if (numberConflict) {
        throw new ConflictException(
          `Screen number ${resolvedScreenNumber} already exists in cinema ${cinema.name}.`,
        );
      }
    }

    const width = dto.screenWidth ?? 14;
    const height = dto.screenHeight ?? 7.5;

    const [inserted] = await db
      .insert(screens)
      .values({
        branchId: cinema.branchId,
        cinemaId: cinema.id,
        name: normalizedName,
        code: normalizedCode,
        screenNumber: resolvedScreenNumber,
        screenType: dto.screenType ?? 'STANDARD_2D',
        customTypeLabel: dto.customTypeLabel?.trim() || null,
        description: dto.description?.trim() || null,
        orientation: dto.orientation ?? 'FRONT_CENTER',
        screenWidth: width.toFixed(3),
        screenHeight: height.toFixed(3),
        screenPositionConfig: {
          centerX: 50,
          centerY: 0,
          centerZ: 3.5,
          tiltDegrees: 4,
        },
        defaultTurnaroundMinutes: dto.defaultTurnaroundMinutes ?? 20,
        status: dto.status ?? 'ACTIVE',
      })
      .returning({ id: screens.id });

    const createdId = inserted!.id;

    await this.auditService.record({
      actorUserId,
      branchId: cinema.branchId,
      action: 'ADMIN_SCREEN_CREATED',
      resourceType: 'screen',
      resourceId: createdId,
      afterState: {
        cinemaId: cinema.id,
        branchId: cinema.branchId,
        name: normalizedName,
        code: normalizedCode,
        screenNumber: resolvedScreenNumber,
        screenType: dto.screenType ?? 'STANDARD_2D',
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return this.getScreenById(createdId);
  }

  async getScreenById(screenId: string): Promise<AdminScreenDetailDto> {
    const db = this.databaseService.getClient();

    const [row] = await db
      .select({
        id: screens.id,
        branchId: screens.branchId,
        branchName: branches.name,
        branchCode: branches.code,
        cinemaId: screens.cinemaId,
        cinemaName: cinemas.name,
        cinemaCode: cinemas.code,
        name: screens.name,
        code: screens.code,
        screenNumber: screens.screenNumber,
        screenType: screens.screenType,
        customTypeLabel: screens.customTypeLabel,
        description: screens.description,
        orientation: screens.orientation,
        screenWidth: screens.screenWidth,
        screenHeight: screens.screenHeight,
        defaultTurnaroundMinutes: screens.defaultTurnaroundMinutes,
        status: screens.status,
        createdAt: screens.createdAt,
        updatedAt: screens.updatedAt,
      })
      .from(screens)
      .innerJoin(branches, eq(branches.id, screens.branchId))
      .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
      .where(eq(screens.id, screenId))
      .limit(1);

    if (!row) {
      throw new NotFoundException('Screen was not found.');
    }

    const [versionRows, showtimeRow] = await Promise.all([
      db
        .select()
        .from(screenLayoutVersions)
        .where(eq(screenLayoutVersions.screenId, screenId))
        .orderBy(desc(screenLayoutVersions.versionNumber)),
      db.select({ total: count() }).from(showtimes).where(eq(showtimes.screenId, screenId)),
    ]);

    const publishedRow =
      versionRows.find((v) => v.isCurrentPublished) ??
      versionRows.find((v) => v.status === 'PUBLISHED') ??
      null;
    const draftRow = versionRows.find((v) => v.status === 'DRAFT') ?? null;

    const emptySummary: LayoutCapacitySummaryDto = {
      totalSellableSeats: 0,
      totalPhysicalSeats: 0,
      activeSeats: 0,
      blockedSeats: 0,
      accessibleSeats: 0,
      nonSellableSeats: 0,
      aisleAndElementCount: 0,
      byCategory: [],
    };

    const [publishedCapacity, draftCapacity] = await Promise.all([
      publishedRow
        ? this.computeCapacitySummaryForVersion(publishedRow.id)
        : Promise.resolve(emptySummary),
      draftRow ? this.computeCapacitySummaryForVersion(draftRow.id) : Promise.resolve(null),
    ]);

    return {
      id: row.id,
      branchId: row.branchId,
      branchName: row.branchName,
      branchCode: row.branchCode,
      cinemaId: row.cinemaId,
      cinemaName: row.cinemaName,
      cinemaCode: row.cinemaCode,
      name: row.name,
      code: row.code,
      screenNumber: row.screenNumber,
      screenType: row.screenType as ScreenTypeValue,
      customTypeLabel: row.customTypeLabel,
      description: row.description,
      orientation: row.orientation as ScreenOrientationValue,
      screenWidth: row.screenWidth,
      screenHeight: row.screenHeight,
      defaultTurnaroundMinutes: row.defaultTurnaroundMinutes,
      status: row.status as ScreenStatusValue,
      totalCapacity: publishedCapacity.totalSellableSeats,
      publishedVersionNumber: publishedRow?.versionNumber ?? null,
      hasDraft: Boolean(draftRow),
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      capacitySummary: publishedCapacity,
      draftCapacitySummary: draftCapacity,
      currentPublishedVersion: publishedRow ? toVersionSummary(publishedRow) : null,
      currentDraftVersion: draftRow ? toVersionSummary(draftRow) : null,
      showtimeCount: Number(showtimeRow[0]?.total ?? 0),
    };
  }

  async updateScreen(
    screenId: string,
    dto: UpdateScreenDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminScreenDetailDto> {
    const existing = await this.getScreenById(screenId);
    const db = this.databaseService.getClient();

    const nextCode = dto.code ? dto.code.trim().toUpperCase() : existing.code;
    const nextNumber = dto.screenNumber ?? existing.screenNumber;

    if (nextCode && nextCode !== existing.code) {
      const [conflict] = await db
        .select({ id: screens.id })
        .from(screens)
        .where(
          and(
            eq(screens.cinemaId, existing.cinemaId),
            sql`upper(${screens.code}) = ${nextCode}`,
            ne(screens.id, screenId),
          ),
        )
        .limit(1);
      if (conflict) {
        throw new ConflictException(`Screen code "${nextCode}" already exists in this cinema.`);
      }
    }

    if (nextNumber !== existing.screenNumber) {
      const [conflict] = await db
        .select({ id: screens.id })
        .from(screens)
        .where(
          and(
            eq(screens.cinemaId, existing.cinemaId),
            eq(screens.screenNumber, nextNumber),
            ne(screens.id, screenId),
          ),
        )
        .limit(1);
      if (conflict) {
        throw new ConflictException(`Screen number ${nextNumber} already exists in this cinema.`);
      }
    }

    await db
      .update(screens)
      .set({
        name: dto.name ? dto.name.trim() : existing.name,
        code: nextCode,
        screenNumber: nextNumber,
        screenType: dto.screenType ?? existing.screenType,
        customTypeLabel:
          dto.customTypeLabel !== undefined
            ? dto.customTypeLabel.trim() || null
            : existing.customTypeLabel,
        description:
          dto.description !== undefined ? dto.description.trim() || null : existing.description,
        orientation: dto.orientation ?? existing.orientation,
        screenWidth:
          dto.screenWidth !== undefined ? dto.screenWidth.toFixed(3) : existing.screenWidth,
        screenHeight:
          dto.screenHeight !== undefined ? dto.screenHeight.toFixed(3) : existing.screenHeight,
        defaultTurnaroundMinutes: dto.defaultTurnaroundMinutes ?? existing.defaultTurnaroundMinutes,
        status: dto.status ?? existing.status,
      })
      .where(eq(screens.id, screenId));

    await this.auditService.record({
      actorUserId,
      branchId: existing.branchId,
      action: 'ADMIN_SCREEN_UPDATED',
      resourceType: 'screen',
      resourceId: screenId,
      beforeState: {
        name: existing.name,
        code: existing.code,
        screenNumber: existing.screenNumber,
        screenType: existing.screenType,
        status: existing.status,
      },
      afterState: {
        name: dto.name ?? existing.name,
        code: nextCode,
        screenNumber: nextNumber,
        screenType: dto.screenType ?? existing.screenType,
        status: dto.status ?? existing.status,
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return this.getScreenById(screenId);
  }

  async updateScreenStatus(
    screenId: string,
    dto: UpdateScreenStatusDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminScreenDetailDto> {
    const existing = await this.getScreenById(screenId);
    const db = this.databaseService.getClient();

    if (dto.status === 'INACTIVE') {
      const [activeShowtime] = await db
        .select({ id: showtimes.id })
        .from(showtimes)
        .where(
          and(
            eq(showtimes.screenId, screenId),
            inArray(showtimes.status, ['SCHEDULED', 'PUBLISHED', 'ACTIVE']),
          ),
        )
        .limit(1);
      if (activeShowtime) {
        throw new ConflictException(
          'Cannot deactivate a screen while scheduled or active showtimes exist.',
        );
      }
    }

    await db.update(screens).set({ status: dto.status }).where(eq(screens.id, screenId));

    await this.auditService.record({
      actorUserId,
      branchId: existing.branchId,
      action: 'ADMIN_SCREEN_STATUS_UPDATED',
      resourceType: 'screen',
      resourceId: screenId,
      beforeState: { status: existing.status },
      afterState: { status: dto.status, reason: dto.reason?.trim() || null },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return this.getScreenById(screenId);
  }
}
