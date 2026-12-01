import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, eq, genres, ilike, movieGenres, or, sql } from '@scenovix/database';
import type { GenreDto, PaginatedResponse } from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { AuditService } from '../../audit/audit.service';
import { CatalogueCacheService } from '../../catalogue-cache/catalogue-cache.service';
import type {
  CreateGenreDto,
  ListGenresQueryDto,
  UpdateGenreDto,
  UpdateGenreStatusDto,
} from './dto/genres.dto';

interface AuditMeta {
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class GenresService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
    private readonly catalogueCache: CatalogueCacheService,
  ) {}

  async listGenres(query: ListGenresQueryDto): Promise<PaginatedResponse<GenreDto>> {
    const db = this.databaseService.getClient();
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const offset = (page - 1) * limit;

    const filters = [];
    if (query.status === 'active') {
      filters.push(eq(genres.isActive, true));
    } else if (query.status === 'archived') {
      filters.push(eq(genres.isActive, false));
    }

    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      filters.push(or(ilike(genres.name, pattern), ilike(genres.slug, pattern)));
    }

    const whereClause = filters.length > 0 ? and(...filters) : undefined;

    const [[totalRow], rows] = await Promise.all([
      db.select({ total: count() }).from(genres).where(whereClause),
      db
        .select()
        .from(genres)
        .where(whereClause)
        .orderBy(asc(genres.name))
        .limit(limit)
        .offset(offset),
    ]);

    const countRows = await db
      .select({ genreId: movieGenres.genreId, total: count() })
      .from(movieGenres)
      .groupBy(movieGenres.genreId);
    const countMap = new Map(countRows.map((row) => [row.genreId, Number(row.total)]));

    const total = Number(totalRow?.total ?? 0);

    return {
      items: rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description ?? null,
        isActive: row.isActive,
        archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
        movieCount: countMap.get(row.id) ?? 0,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      })),
      meta: {
        page,
        limit,
        totalItems: total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async createGenre(dto: CreateGenreDto, actorUserId: string, meta: AuditMeta): Promise<GenreDto> {
    const db = this.databaseService.getClient();
    const normalizedSlug = dto.slug.trim().toLowerCase();
    const normalizedName = dto.name.trim();

    const [conflict] = await db
      .select({ id: genres.id })
      .from(genres)
      .where(
        or(eq(genres.slug, normalizedSlug), sql`lower(${genres.name}) = lower(${normalizedName})`),
      )
      .limit(1);

    if (conflict) {
      throw new ConflictException('A genre with this name or slug already exists.');
    }

    const [created] = await db
      .insert(genres)
      .values({
        name: normalizedName,
        slug: normalizedSlug,
        description: dto.description?.trim() || null,
        isActive: true,
      })
      .returning();

    await this.auditService.record({
      actorUserId,
      action: 'GENRE_CREATED',
      resourceType: 'genre',
      resourceId: created!.id,
      afterState: {
        name: created!.name,
        slug: created!.slug,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    this.catalogueCache.invalidateAll();

    return {
      id: created!.id,
      name: created!.name,
      slug: created!.slug,
      description: created!.description ?? null,
      isActive: created!.isActive,
      archivedAt: created!.archivedAt ? created!.archivedAt.toISOString() : null,
      movieCount: 0,
      createdAt: created!.createdAt.toISOString(),
      updatedAt: created!.updatedAt.toISOString(),
    };
  }

  async updateGenre(
    genreId: string,
    dto: UpdateGenreDto,
    actorUserId: string,
    meta: AuditMeta,
  ): Promise<GenreDto> {
    const db = this.databaseService.getClient();
    const [existing] = await db.select().from(genres).where(eq(genres.id, genreId)).limit(1);
    if (!existing) {
      throw new NotFoundException('Genre not found.');
    }

    const nextName = dto.name !== undefined ? dto.name.trim() : existing.name;
    const nextSlug = dto.slug !== undefined ? dto.slug.trim().toLowerCase() : existing.slug;

    const [conflict] = await db
      .select({ id: genres.id })
      .from(genres)
      .where(
        and(
          sql`${genres.id} <> ${genreId}`,
          or(eq(genres.slug, nextSlug), sql`lower(${genres.name}) = lower(${nextName})`),
        ),
      )
      .limit(1);

    if (conflict) {
      throw new ConflictException('Another genre already uses this name or slug.');
    }

    const [updated] = await db
      .update(genres)
      .set({
        name: nextName,
        slug: nextSlug,
        description:
          dto.description !== undefined ? dto.description.trim() || null : existing.description,
      })
      .where(eq(genres.id, genreId))
      .returning();

    const [movieCountRow] = await db
      .select({ total: count() })
      .from(movieGenres)
      .where(eq(movieGenres.genreId, genreId));

    await this.auditService.record({
      actorUserId,
      action: 'GENRE_UPDATED',
      resourceType: 'genre',
      resourceId: genreId,
      beforeState: { name: existing.name, slug: existing.slug, description: existing.description },
      afterState: { name: updated!.name, slug: updated!.slug, description: updated!.description },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    this.catalogueCache.invalidateAll();

    return {
      id: updated!.id,
      name: updated!.name,
      slug: updated!.slug,
      description: updated!.description ?? null,
      isActive: updated!.isActive,
      archivedAt: updated!.archivedAt ? updated!.archivedAt.toISOString() : null,
      movieCount: Number(movieCountRow?.total ?? 0),
      createdAt: updated!.createdAt.toISOString(),
      updatedAt: updated!.updatedAt.toISOString(),
    };
  }

  async updateGenreStatus(
    genreId: string,
    dto: UpdateGenreStatusDto,
    actorUserId: string,
    meta: AuditMeta,
  ): Promise<GenreDto> {
    const db = this.databaseService.getClient();
    const [existing] = await db.select().from(genres).where(eq(genres.id, genreId)).limit(1);
    if (!existing) {
      throw new NotFoundException('Genre not found.');
    }

    const [updated] = await db
      .update(genres)
      .set({
        isActive: dto.isActive,
        archivedAt: dto.isActive ? null : new Date(),
      })
      .where(eq(genres.id, genreId))
      .returning();

    const [movieCountRow] = await db
      .select({ total: count() })
      .from(movieGenres)
      .where(eq(movieGenres.genreId, genreId));

    await this.auditService.record({
      actorUserId,
      action: dto.isActive ? 'GENRE_ACTIVATED' : 'GENRE_ARCHIVED',
      resourceType: 'genre',
      resourceId: genreId,
      beforeState: { isActive: existing.isActive },
      afterState: { isActive: updated!.isActive },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    this.catalogueCache.invalidateAll();

    return {
      id: updated!.id,
      name: updated!.name,
      slug: updated!.slug,
      description: updated!.description ?? null,
      isActive: updated!.isActive,
      archivedAt: updated!.archivedAt ? updated!.archivedAt.toISOString() : null,
      movieCount: Number(movieCountRow?.total ?? 0),
      createdAt: updated!.createdAt.toISOString(),
      updatedAt: updated!.updatedAt.toISOString(),
    };
  }
}
