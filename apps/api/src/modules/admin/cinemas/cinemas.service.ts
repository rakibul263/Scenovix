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
  ne,
  or,
  screenLayoutVersions,
  screens,
  seats,
  showtimes,
  sql,
} from '@scenovix/database';
import type {
  AdminCinemaDetailDto,
  AdminCinemaScreenItemDto,
  AdminCinemaSummaryDto,
  CinemaStatusValue,
  PaginatedResponse,
  ScreenOrientationValue,
  ScreenStatusValue,
  ScreenTypeValue,
} from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { AuditService } from '../../audit/audit.service';
import {
  CreateCinemaDto,
  ListCinemasQueryDto,
  UpdateCinemaDto,
  UpdateCinemaStatusDto,
} from './dto/cinemas.dto';

@Injectable()
export class CinemasService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
  ) {}

  async listCinemas(query: ListCinemasQueryDto): Promise<PaginatedResponse<AdminCinemaSummaryDto>> {
    const db = this.databaseService.getClient();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const offset = (page - 1) * limit;

    const conditions = [];
    if (query.branchId) {
      conditions.push(eq(cinemas.branchId, query.branchId));
    }
    if (query.status) {
      conditions.push(eq(cinemas.status, query.status));
    }
    if (query.search?.trim()) {
      const term = `%${query.search.trim()}%`;
      conditions.push(
        or(
          ilike(cinemas.name, term),
          ilike(cinemas.code, term),
          ilike(cinemas.locationWithinBranch, term),
        )!,
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [totalRow] = await db.select({ total: count() }).from(cinemas).where(whereClause);
    const totalItems = Number(totalRow?.total ?? 0);

    const orderColumn =
      query.sortBy === 'name'
        ? cinemas.name
        : query.sortBy === 'code'
          ? cinemas.code
          : query.sortBy === 'status'
            ? cinemas.status
            : cinemas.createdAt;
    const orderDirection = query.sortOrder === 'asc' ? asc(orderColumn) : desc(orderColumn);

    const rows = await db
      .select({
        id: cinemas.id,
        branchId: cinemas.branchId,
        branchName: branches.name,
        branchCode: branches.code,
        name: cinemas.name,
        code: cinemas.code,
        locationWithinBranch: cinemas.locationWithinBranch,
        description: cinemas.description,
        status: cinemas.status,
        createdAt: cinemas.createdAt,
        updatedAt: cinemas.updatedAt,
      })
      .from(cinemas)
      .innerJoin(branches, eq(branches.id, cinemas.branchId))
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

    const cinemaIds = rows.map((r) => r.id);

    const [screenCounts, capacityRows] = await Promise.all([
      db
        .select({
          cinemaId: screens.cinemaId,
          total: count(),
        })
        .from(screens)
        .where(inArray(screens.cinemaId, cinemaIds))
        .groupBy(screens.cinemaId),
      db
        .select({
          cinemaId: screens.cinemaId,
          totalCapacity: count(),
        })
        .from(seats)
        .innerJoin(screenLayoutVersions, eq(screenLayoutVersions.id, seats.layoutVersionId))
        .innerJoin(screens, eq(screens.id, screenLayoutVersions.screenId))
        .where(
          and(
            inArray(screens.cinemaId, cinemaIds),
            eq(screenLayoutVersions.isCurrentPublished, true),
            eq(seats.status, 'ACTIVE'),
            eq(seats.isSellable, true),
          ),
        )
        .groupBy(screens.cinemaId),
    ]);

    const screenCountMap = new Map(screenCounts.map((r) => [r.cinemaId, Number(r.total)]));
    const capacityMap = new Map(capacityRows.map((r) => [r.cinemaId, Number(r.totalCapacity)]));

    const items: AdminCinemaSummaryDto[] = rows.map((row) => ({
      id: row.id,
      branchId: row.branchId,
      branchName: row.branchName,
      branchCode: row.branchCode,
      name: row.name,
      code: row.code,
      locationWithinBranch: row.locationWithinBranch,
      description: row.description,
      status: row.status as CinemaStatusValue,
      screenCount: screenCountMap.get(row.id) ?? 0,
      totalCapacity: capacityMap.get(row.id) ?? 0,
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

  async createCinema(
    dto: CreateCinemaDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminCinemaDetailDto> {
    const db = this.databaseService.getClient();
    const normalizedCode = dto.code.trim().toUpperCase();
    const normalizedName = dto.name.trim();

    const [branch] = await db
      .select({ id: branches.id, name: branches.name, status: branches.status })
      .from(branches)
      .where(eq(branches.id, dto.branchId))
      .limit(1);

    if (!branch) {
      throw new NotFoundException('Assigned branch was not found.');
    }
    if (branch.status === 'ARCHIVED') {
      throw new BadRequestException('Cannot create a cinema inside an archived branch.');
    }

    const [codeConflict] = await db
      .select({ id: cinemas.id })
      .from(cinemas)
      .where(
        and(eq(cinemas.branchId, dto.branchId), sql`upper(${cinemas.code}) = ${normalizedCode}`),
      )
      .limit(1);

    if (codeConflict) {
      throw new ConflictException(
        `Cinema code "${normalizedCode}" already exists in branch ${branch.name}.`,
      );
    }

    const [nameConflict] = await db
      .select({ id: cinemas.id })
      .from(cinemas)
      .where(
        and(
          eq(cinemas.branchId, dto.branchId),
          sql`lower(${cinemas.name}) = ${normalizedName.toLowerCase()}`,
        ),
      )
      .limit(1);

    if (nameConflict) {
      throw new ConflictException(
        `Cinema name "${normalizedName}" already exists in branch ${branch.name}.`,
      );
    }

    const [inserted] = await db.transaction(async (tx) => {
      return tx
        .insert(cinemas)
        .values({
          branchId: dto.branchId,
          name: normalizedName,
          code: normalizedCode,
          locationWithinBranch: dto.locationWithinBranch?.trim() || null,
          description: dto.description?.trim() || null,
          status: dto.status ?? 'ACTIVE',
        })
        .returning({ id: cinemas.id });
    });

    const createdId = inserted!.id;

    await this.auditService.record({
      actorUserId,
      branchId: dto.branchId,
      action: 'ADMIN_CINEMA_CREATED',
      resourceType: 'cinema',
      resourceId: createdId,
      afterState: {
        branchId: dto.branchId,
        name: normalizedName,
        code: normalizedCode,
        status: dto.status ?? 'ACTIVE',
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return this.getCinemaById(createdId);
  }

  async getCinemaById(cinemaId: string): Promise<AdminCinemaDetailDto> {
    const db = this.databaseService.getClient();

    const [cinemaRow] = await db
      .select({
        id: cinemas.id,
        branchId: cinemas.branchId,
        branchName: branches.name,
        branchCode: branches.code,
        name: cinemas.name,
        code: cinemas.code,
        locationWithinBranch: cinemas.locationWithinBranch,
        description: cinemas.description,
        status: cinemas.status,
        createdAt: cinemas.createdAt,
        updatedAt: cinemas.updatedAt,
      })
      .from(cinemas)
      .innerJoin(branches, eq(branches.id, cinemas.branchId))
      .where(eq(cinemas.id, cinemaId))
      .limit(1);

    if (!cinemaRow) {
      throw new NotFoundException('Cinema was not found.');
    }

    const screenRows = await db
      .select({
        id: screens.id,
        name: screens.name,
        code: screens.code,
        screenNumber: screens.screenNumber,
        screenType: screens.screenType,
        customTypeLabel: screens.customTypeLabel,
        orientation: screens.orientation,
        status: screens.status,
      })
      .from(screens)
      .where(eq(screens.cinemaId, cinemaId))
      .orderBy(asc(screens.screenNumber));

    const screenIds = screenRows.map((s) => s.id);
    const capacityByScreen = new Map<string, number>();
    const publishedVersionByScreen = new Map<string, number>();
    const draftScreenSet = new Set<string>();

    if (screenIds.length > 0) {
      const [seatCounts, versions] = await Promise.all([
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

      for (const row of seatCounts) {
        capacityByScreen.set(row.screenId, Number(row.capacity));
      }
      for (const v of versions) {
        if (v.isCurrentPublished) {
          publishedVersionByScreen.set(v.screenId, v.versionNumber);
        }
        if (v.status === 'DRAFT') {
          draftScreenSet.add(v.screenId);
        }
      }
    }

    const screenItems: AdminCinemaScreenItemDto[] = screenRows.map((row) => ({
      id: row.id,
      name: row.name,
      code: row.code,
      screenNumber: row.screenNumber,
      screenType: row.screenType as ScreenTypeValue,
      customTypeLabel: row.customTypeLabel,
      orientation: row.orientation as ScreenOrientationValue,
      status: row.status as ScreenStatusValue,
      totalCapacity: capacityByScreen.get(row.id) ?? 0,
      publishedVersionNumber: publishedVersionByScreen.get(row.id) ?? null,
      hasDraft: draftScreenSet.has(row.id),
    }));

    const totalCapacity = screenItems.reduce((sum, item) => sum + item.totalCapacity, 0);

    return {
      id: cinemaRow.id,
      branchId: cinemaRow.branchId,
      branchName: cinemaRow.branchName,
      branchCode: cinemaRow.branchCode,
      name: cinemaRow.name,
      code: cinemaRow.code,
      locationWithinBranch: cinemaRow.locationWithinBranch,
      description: cinemaRow.description,
      status: cinemaRow.status as CinemaStatusValue,
      screenCount: screenItems.length,
      totalCapacity,
      createdAt: cinemaRow.createdAt.toISOString(),
      updatedAt: cinemaRow.updatedAt.toISOString(),
      screens: screenItems,
    };
  }

  async updateCinema(
    cinemaId: string,
    dto: UpdateCinemaDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminCinemaDetailDto> {
    const existing = await this.getCinemaById(cinemaId);
    const db = this.databaseService.getClient();

    const nextCode = dto.code ? dto.code.trim().toUpperCase() : existing.code;
    const nextName = dto.name ? dto.name.trim() : existing.name;

    if (nextCode !== existing.code) {
      const [conflict] = await db
        .select({ id: cinemas.id })
        .from(cinemas)
        .where(
          and(
            eq(cinemas.branchId, existing.branchId),
            sql`upper(${cinemas.code}) = ${nextCode}`,
            ne(cinemas.id, cinemaId),
          ),
        )
        .limit(1);
      if (conflict) {
        throw new ConflictException(`Cinema code "${nextCode}" is already used in this branch.`);
      }
    }

    if (nextName.toLowerCase() !== existing.name.toLowerCase()) {
      const [conflict] = await db
        .select({ id: cinemas.id })
        .from(cinemas)
        .where(
          and(
            eq(cinemas.branchId, existing.branchId),
            sql`lower(${cinemas.name}) = ${nextName.toLowerCase()}`,
            ne(cinemas.id, cinemaId),
          ),
        )
        .limit(1);
      if (conflict) {
        throw new ConflictException(`Cinema name "${nextName}" is already used in this branch.`);
      }
    }

    await db
      .update(cinemas)
      .set({
        name: nextName,
        code: nextCode,
        locationWithinBranch:
          dto.locationWithinBranch !== undefined
            ? dto.locationWithinBranch.trim() || null
            : existing.locationWithinBranch,
        description:
          dto.description !== undefined ? dto.description.trim() || null : existing.description,
        status: dto.status ?? existing.status,
      })
      .where(eq(cinemas.id, cinemaId));

    await this.auditService.record({
      actorUserId,
      branchId: existing.branchId,
      action: 'ADMIN_CINEMA_UPDATED',
      resourceType: 'cinema',
      resourceId: cinemaId,
      beforeState: {
        name: existing.name,
        code: existing.code,
        locationWithinBranch: existing.locationWithinBranch,
        status: existing.status,
      },
      afterState: {
        name: nextName,
        code: nextCode,
        locationWithinBranch:
          dto.locationWithinBranch !== undefined
            ? dto.locationWithinBranch.trim() || null
            : existing.locationWithinBranch,
        status: dto.status ?? existing.status,
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return this.getCinemaById(cinemaId);
  }

  async updateCinemaStatus(
    cinemaId: string,
    dto: UpdateCinemaStatusDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<AdminCinemaDetailDto> {
    const existing = await this.getCinemaById(cinemaId);
    const db = this.databaseService.getClient();

    if (dto.status === 'ARCHIVED') {
      const activeScreens = existing.screens.filter((s) => s.status === 'ACTIVE');
      if (activeScreens.length > 0) {
        throw new ConflictException(
          'Deactivate all active screens inside this cinema before archiving it.',
        );
      }

      if (existing.screens.length > 0) {
        const [activeShowtime] = await db
          .select({ id: showtimes.id })
          .from(showtimes)
          .where(
            and(
              inArray(
                showtimes.screenId,
                existing.screens.map((s) => s.id),
              ),
              inArray(showtimes.status, ['SCHEDULED', 'PUBLISHED', 'ACTIVE']),
            ),
          )
          .limit(1);

        if (activeShowtime) {
          throw new ConflictException(
            'Cannot archive cinema while scheduled or active showtimes exist.',
          );
        }
      }
    }

    await db.update(cinemas).set({ status: dto.status }).where(eq(cinemas.id, cinemaId));

    await this.auditService.record({
      actorUserId,
      branchId: existing.branchId,
      action: 'ADMIN_CINEMA_STATUS_UPDATED',
      resourceType: 'cinema',
      resourceId: cinemaId,
      beforeState: { status: existing.status },
      afterState: { status: dto.status, reason: dto.reason?.trim() || null },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return this.getCinemaById(cinemaId);
  }
}
