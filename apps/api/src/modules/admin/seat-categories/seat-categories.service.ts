import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  count,
  eq,
  ne,
  screenLayoutVersions,
  seatCategories,
  seats,
  sql,
} from '@scenovix/database';
import type { SeatCategoryDto } from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { AuditService } from '../../audit/audit.service';
import {
  CreateSeatCategoryDto,
  UpdateSeatCategoryDto,
  UpdateSeatCategoryStatusDto,
} from './dto/seat-categories.dto';

function toCategoryDto(
  row: typeof seatCategories.$inferSelect,
  seatUsageCount?: number,
): SeatCategoryDto {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    categoryType: row.categoryType,
    description: row.description,
    colorHex: row.colorHex,
    basePriceMultiplier: row.basePriceMultiplier,
    isAccessibleDefault: row.isAccessibleDefault,
    isSellable: row.isSellable,
    isActive: row.isActive,
    displayOrder: row.displayOrder,
    seatUsageCount,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class SeatCategoriesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
  ) {}

  async listCategories(includeInactive = true): Promise<SeatCategoryDto[]> {
    const db = this.databaseService.getClient();
    const whereClause = includeInactive ? undefined : eq(seatCategories.isActive, true);

    const [rows, usageRows] = await Promise.all([
      db
        .select()
        .from(seatCategories)
        .where(whereClause)
        .orderBy(asc(seatCategories.displayOrder), asc(seatCategories.name)),
      db
        .select({
          categoryId: seats.categoryId,
          total: count(),
        })
        .from(seats)
        .groupBy(seats.categoryId),
    ]);

    const usageMap = new Map(usageRows.map((u) => [u.categoryId, Number(u.total)]));
    return rows.map((row) => toCategoryDto(row, usageMap.get(row.id) ?? 0));
  }

  async createCategory(
    dto: CreateSeatCategoryDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<SeatCategoryDto> {
    const db = this.databaseService.getClient();
    const normalizedCode = dto.code.trim().toUpperCase();

    const [conflict] = await db
      .select({ id: seatCategories.id })
      .from(seatCategories)
      .where(sql`upper(${seatCategories.code}) = ${normalizedCode}`)
      .limit(1);

    if (conflict) {
      throw new ConflictException(`Seat category code "${normalizedCode}" already exists.`);
    }

    const [inserted] = await db
      .insert(seatCategories)
      .values({
        code: normalizedCode,
        name: dto.name.trim(),
        categoryType: dto.categoryType?.trim().toUpperCase() || 'CUSTOM',
        description: dto.description?.trim() || null,
        colorHex: dto.colorHex.trim().toLowerCase(),
        basePriceMultiplier: (dto.basePriceMultiplier ?? 1).toFixed(2),
        isAccessibleDefault: dto.isAccessibleDefault ?? false,
        isSellable: dto.isSellable ?? true,
        isActive: dto.isActive ?? true,
        displayOrder: dto.displayOrder ?? 0,
      })
      .returning();

    await this.auditService.record({
      actorUserId,
      action: 'ADMIN_SEAT_CATEGORY_CREATED',
      resourceType: 'seat_category',
      resourceId: inserted!.id,
      afterState: {
        code: inserted!.code,
        name: inserted!.name,
        colorHex: inserted!.colorHex,
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return toCategoryDto(inserted!, 0);
  }

  async updateCategory(
    categoryId: string,
    dto: UpdateSeatCategoryDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<SeatCategoryDto> {
    const db = this.databaseService.getClient();
    const [existing] = await db
      .select()
      .from(seatCategories)
      .where(eq(seatCategories.id, categoryId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Seat category was not found.');
    }

    const nextCode = dto.code ? dto.code.trim().toUpperCase() : existing.code;
    if (nextCode !== existing.code) {
      const [conflict] = await db
        .select({ id: seatCategories.id })
        .from(seatCategories)
        .where(
          and(sql`upper(${seatCategories.code}) = ${nextCode}`, ne(seatCategories.id, categoryId)),
        )
        .limit(1);

      if (conflict) {
        throw new ConflictException(`Seat category code "${nextCode}" already exists.`);
      }
    }

    const [updated] = await db
      .update(seatCategories)
      .set({
        code: nextCode,
        name: dto.name ? dto.name.trim() : existing.name,
        categoryType: dto.categoryType
          ? dto.categoryType.trim().toUpperCase()
          : existing.categoryType,
        description:
          dto.description !== undefined ? dto.description.trim() || null : existing.description,
        colorHex: dto.colorHex ? dto.colorHex.trim().toLowerCase() : existing.colorHex,
        basePriceMultiplier:
          dto.basePriceMultiplier !== undefined
            ? dto.basePriceMultiplier.toFixed(2)
            : existing.basePriceMultiplier,
        isAccessibleDefault: dto.isAccessibleDefault ?? existing.isAccessibleDefault,
        isSellable: dto.isSellable ?? existing.isSellable,
        isActive: dto.isActive ?? existing.isActive,
        displayOrder: dto.displayOrder ?? existing.displayOrder,
      })
      .where(eq(seatCategories.id, categoryId))
      .returning();

    await this.auditService.record({
      actorUserId,
      action: 'ADMIN_SEAT_CATEGORY_UPDATED',
      resourceType: 'seat_category',
      resourceId: categoryId,
      beforeState: {
        code: existing.code,
        name: existing.name,
        colorHex: existing.colorHex,
        isActive: existing.isActive,
      },
      afterState: {
        code: updated!.code,
        name: updated!.name,
        colorHex: updated!.colorHex,
        isActive: updated!.isActive,
      },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return toCategoryDto(updated!);
  }

  async updateCategoryStatus(
    categoryId: string,
    dto: UpdateSeatCategoryStatusDto,
    actorUserId: string,
    context?: { ipAddress?: string; userAgent?: string },
  ): Promise<SeatCategoryDto> {
    const db = this.databaseService.getClient();
    const [existing] = await db
      .select()
      .from(seatCategories)
      .where(eq(seatCategories.id, categoryId))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Seat category was not found.');
    }

    if (!dto.isActive) {
      const [activeUsage] = await db
        .select({ total: count() })
        .from(seats)
        .innerJoin(screenLayoutVersions, eq(screenLayoutVersions.id, seats.layoutVersionId))
        .where(
          and(
            eq(seats.categoryId, categoryId),
            eq(screenLayoutVersions.isCurrentPublished, true),
            eq(seats.status, 'ACTIVE'),
          ),
        );

      if (Number(activeUsage?.total ?? 0) > 0) {
        throw new ConflictException(
          'Cannot deactivate a seat category that is currently used in active published layouts.',
        );
      }
    }

    const [updated] = await db
      .update(seatCategories)
      .set({ isActive: dto.isActive })
      .where(eq(seatCategories.id, categoryId))
      .returning();

    await this.auditService.record({
      actorUserId,
      action: 'ADMIN_SEAT_CATEGORY_STATUS_UPDATED',
      resourceType: 'seat_category',
      resourceId: categoryId,
      beforeState: { isActive: existing.isActive },
      afterState: { isActive: dto.isActive },
      ipAddress: context?.ipAddress,
      userAgent: context?.userAgent,
    });

    return toCategoryDto(updated!);
  }
}
