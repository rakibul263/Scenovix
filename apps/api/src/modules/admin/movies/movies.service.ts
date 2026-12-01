import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  genres,
  gte,
  ilike,
  inArray,
  lte,
  movieBranches,
  movieCast,
  movieGenres,
  movieMedia,
  movies,
  or,
  showtimes,
  sql,
} from '@scenovix/database';
import type {
  AdminMovieDetailDto,
  AdminMovieSummaryDto,
  CastCreditTypeValue,
  MovieMediaStorageProviderValue,
  MovieMediaTypeValue,
  MovieStatusValue,
  PaginatedResponse,
} from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { AuditService } from '../../audit/audit.service';
import { CatalogueCacheService } from '../../catalogue-cache/catalogue-cache.service';
import { RealtimeRoomBuilder } from '../../realtime/realtime.constants';
import { RealtimeEventPublisher } from '../../realtime/realtime-event-publisher.service';
import { CastCrewService } from '../cast-crew/cast-crew.service';
import { MovieBranchesService } from '../movie-branches/movie-branches.service';
import { MovieMediaService } from '../movie-media/movie-media.service';
import type {
  CreateMovieDto,
  ListMoviesQueryDto,
  UpdateMovieDto,
  UpdateMovieStatusDto,
} from './dto/movies.dto';

interface AuditMeta {
  ipAddress?: string;
  userAgent?: string;
}

const ALLOWED_MOVIE_TRANSITIONS: Record<MovieStatusValue, MovieStatusValue[]> = {
  DRAFT: ['PUBLISHED', 'COMING_SOON', 'NOW_SHOWING', 'ARCHIVED'],
  COMING_SOON: ['PUBLISHED', 'NOW_SHOWING', 'DRAFT', 'ARCHIVED'],
  PUBLISHED: ['NOW_SHOWING', 'COMING_SOON', 'ENDED', 'DRAFT', 'ARCHIVED'],
  NOW_SHOWING: ['ENDED', 'PUBLISHED', 'ARCHIVED'],
  ENDED: ['NOW_SHOWING', 'PUBLISHED', 'ARCHIVED'],
  ARCHIVED: ['DRAFT'],
};

@Injectable()
export class MoviesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
    private readonly movieMediaService: MovieMediaService,
    private readonly castCrewService: CastCrewService,
    private readonly movieBranchesService: MovieBranchesService,
    private readonly catalogueCache: CatalogueCacheService,
    private readonly realtimePublisher: RealtimeEventPublisher,
  ) {}

  async listMovies(query: ListMoviesQueryDto): Promise<PaginatedResponse<AdminMovieSummaryDto>> {
    const db = this.databaseService.getClient();
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const offset = (page - 1) * limit;

    const filters = [];
    if (query.status) {
      filters.push(eq(movies.status, query.status));
    }
    if (query.language?.trim()) {
      const langPattern = `%${query.language.trim()}%`;
      filters.push(ilike(movies.language, langPattern));
    }
    if (query.releaseDateFrom) {
      filters.push(gte(movies.releaseDate, query.releaseDateFrom));
    }
    if (query.releaseDateTo) {
      filters.push(lte(movies.releaseDate, query.releaseDateTo));
    }
    if (query.search?.trim()) {
      const pattern = `%${query.search.trim()}%`;
      filters.push(
        or(
          ilike(movies.title, pattern),
          ilike(movies.originalTitle, pattern),
          ilike(movies.slug, pattern),
          ilike(movies.director, pattern),
        ),
      );
    }
    if (query.genreId) {
      const matchingMovieRows = await db
        .select({ movieId: movieGenres.movieId })
        .from(movieGenres)
        .where(eq(movieGenres.genreId, query.genreId));
      const matchingIds = matchingMovieRows.map((row) => row.movieId);
      if (matchingIds.length === 0) {
        return {
          items: [],
          meta: { page, limit, totalItems: 0, totalPages: 1 },
        };
      }
      filters.push(inArray(movies.id, matchingIds));
    }

    const whereClause = filters.length > 0 ? and(...filters) : undefined;
    const sortDir = query.sortOrder === 'asc' ? asc : desc;
    const orderByColumn =
      query.sortBy === 'title'
        ? sortDir(movies.title)
        : query.sortBy === 'releaseDate'
          ? sortDir(movies.releaseDate)
          : query.sortBy === 'durationMinutes'
            ? sortDir(movies.durationMinutes)
            : query.sortBy === 'status'
              ? sortDir(movies.status)
              : sortDir(movies.createdAt);

    const [[totalRow], rows] = await Promise.all([
      db.select({ total: count() }).from(movies).where(whereClause),
      db
        .select()
        .from(movies)
        .where(whereClause)
        .orderBy(orderByColumn)
        .limit(limit)
        .offset(offset),
    ]);

    const total = Number(totalRow?.total ?? 0);
    if (rows.length === 0) {
      return {
        items: [],
        meta: {
          page,
          limit,
          totalItems: total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      };
    }

    const movieIds = rows.map((row) => row.id);
    const [genreLinkRows, mediaRows, branchCountRows, showtimeCountRows] = await Promise.all([
      db
        .select({
          movieId: movieGenres.movieId,
          genreId: genres.id,
          genreName: genres.name,
          genreSlug: genres.slug,
        })
        .from(movieGenres)
        .innerJoin(genres, eq(genres.id, movieGenres.genreId))
        .where(inArray(movieGenres.movieId, movieIds))
        .orderBy(asc(genres.name)),
      db
        .select()
        .from(movieMedia)
        .where(inArray(movieMedia.movieId, movieIds))
        .orderBy(desc(movieMedia.isPrimary), asc(movieMedia.displayOrder)),
      db
        .select({ movieId: movieBranches.movieId, total: count() })
        .from(movieBranches)
        .where(and(inArray(movieBranches.movieId, movieIds), eq(movieBranches.isAvailable, true)))
        .groupBy(movieBranches.movieId),
      db
        .select({ movieId: showtimes.movieId, total: count() })
        .from(showtimes)
        .where(inArray(showtimes.movieId, movieIds))
        .groupBy(showtimes.movieId),
    ]);

    const genresByMovie = new Map<string, Array<{ id: string; name: string; slug: string }>>();
    for (const row of genreLinkRows) {
      const list = genresByMovie.get(row.movieId) ?? [];
      list.push({ id: row.genreId, name: row.genreName, slug: row.genreSlug });
      genresByMovie.set(row.movieId, list);
    }

    const mediaByMovie = new Map<string, Array<typeof movieMedia.$inferSelect>>();
    for (const row of mediaRows) {
      const list = mediaByMovie.get(row.movieId) ?? [];
      list.push(row);
      mediaByMovie.set(row.movieId, list);
    }

    const branchCountMap = new Map(branchCountRows.map((r) => [r.movieId, Number(r.total)]));
    const showtimeCountMap = new Map(showtimeCountRows.map((r) => [r.movieId, Number(r.total)]));

    return {
      items: rows.map((row) =>
        this.mapMovieSummary(
          row,
          genresByMovie.get(row.id) ?? [],
          mediaByMovie.get(row.id) ?? [],
          branchCountMap.get(row.id) ?? 0,
          showtimeCountMap.get(row.id) ?? 0,
        ),
      ),
      meta: {
        page,
        limit,
        totalItems: total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  async getMovieById(movieId: string): Promise<AdminMovieDetailDto> {
    const db = this.databaseService.getClient();
    const [movie] = await db.select().from(movies).where(eq(movies.id, movieId)).limit(1);
    if (!movie) {
      throw new NotFoundException('Movie not found.');
    }

    const [genreLinkRows, mediaRows, castRows, branchOverview, [showtimeCountRow]] =
      await Promise.all([
        db
          .select({
            id: genres.id,
            name: genres.name,
            slug: genres.slug,
          })
          .from(movieGenres)
          .innerJoin(genres, eq(genres.id, movieGenres.genreId))
          .where(eq(movieGenres.movieId, movieId))
          .orderBy(asc(genres.name)),
        db
          .select()
          .from(movieMedia)
          .where(eq(movieMedia.movieId, movieId))
          .orderBy(desc(movieMedia.isPrimary), asc(movieMedia.displayOrder)),
        db
          .select()
          .from(movieCast)
          .where(eq(movieCast.movieId, movieId))
          .orderBy(asc(movieCast.billingOrder), asc(movieCast.createdAt)),
        this.movieBranchesService.getMovieBranchAssignments(movieId),
        db.select({ total: count() }).from(showtimes).where(eq(showtimes.movieId, movieId)),
      ]);

    const assignedItems = branchOverview.branches
      .map((entry) => entry.assignment)
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null);
    const activeAssignedCount = assignedItems.filter((a) => a.isAvailable).length;

    const summary = this.mapMovieSummary(
      movie,
      genreLinkRows,
      mediaRows,
      activeAssignedCount,
      Number(showtimeCountRow?.total ?? 0),
    );

    return {
      ...summary,
      fullSynopsis: movie.fullSynopsis ?? null,
      media: mediaRows.map((m) => ({
        id: m.id,
        movieId: m.movieId,
        mediaType: m.mediaType as MovieMediaTypeValue,
        url: m.url,
        storageProvider: m.storageProvider as MovieMediaStorageProviderValue,
        storageKey: m.storageKey ?? null,
        mimeType: m.mimeType ?? null,
        fileSizeBytes: m.fileSizeBytes ?? null,
        altText: m.altText ?? null,
        displayOrder: m.displayOrder,
        isPrimary: m.isPrimary,
        createdAt: m.createdAt.toISOString(),
      })),
      castAndCrew: castRows.map((c) => ({
        id: c.id,
        movieId: c.movieId,
        personName: c.personName,
        characterName: c.characterName ?? null,
        creditType: c.creditType as CastCreditTypeValue,
        roleType: c.roleType,
        biography: c.biography ?? null,
        billingOrder: c.billingOrder,
        profileImageUrl: c.profileImageUrl ?? null,
        createdAt: c.createdAt.toISOString(),
      })),
      branchAssignments: assignedItems,
      allowedStatusTransitions: ALLOWED_MOVIE_TRANSITIONS[movie.status as MovieStatusValue] ?? [],
    };
  }

  async createMovie(
    dto: CreateMovieDto,
    actorUserId: string,
    meta: AuditMeta,
  ): Promise<AdminMovieDetailDto> {
    const db = this.databaseService.getClient();
    const normalizedSlug = dto.slug.trim().toLowerCase();

    if (dto.releaseDate && dto.endDate && dto.endDate < dto.releaseDate) {
      throw new BadRequestException('End date cannot be earlier than release date.');
    }

    const [slugConflict] = await db
      .select({ id: movies.id })
      .from(movies)
      .where(sql`lower(${movies.slug}) = lower(${normalizedSlug})`)
      .limit(1);

    if (slugConflict) {
      throw new ConflictException('A movie with this slug already exists.');
    }

    const uniqueGenreIds = Array.from(new Set(dto.genreIds ?? []));
    if (uniqueGenreIds.length > 0) {
      const foundGenres = await db
        .select({ id: genres.id, isActive: genres.isActive })
        .from(genres)
        .where(inArray(genres.id, uniqueGenreIds));
      if (foundGenres.length !== uniqueGenreIds.length) {
        throw new BadRequestException('One or more selected genres do not exist.');
      }
      if (foundGenres.some((g) => !g.isActive)) {
        throw new BadRequestException('Archived genres cannot be assigned to new movies.');
      }
    }

    const normalizedMedia = this.movieMediaService.normalizeMediaItems(dto.media ?? []);
    const initialStatus = dto.status ?? 'DRAFT';
    const isInitialPublish = ['PUBLISHED', 'COMING_SOON', 'NOW_SHOWING'].includes(initialStatus);

    const movieId = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(movies)
        .values({
          title: dto.title.trim(),
          originalTitle: dto.originalTitle?.trim() || null,
          slug: normalizedSlug,
          description: dto.description?.trim() || null,
          fullSynopsis: dto.fullSynopsis?.trim() || null,
          durationMinutes: dto.durationMinutes,
          releaseDate: dto.releaseDate || null,
          endDate: dto.endDate || null,
          language: dto.language.trim(),
          supportedLanguages: Array.from(
            new Set(
              (dto.audioLanguages && dto.audioLanguages.length > 0
                ? dto.audioLanguages
                : [dto.language]
              )
                .map((lang) => lang.trim())
                .filter(Boolean),
            ),
          ),
          subtitleLanguages: Array.from(
            new Set((dto.subtitleLanguages ?? []).map((lang) => lang.trim()).filter(Boolean)),
          ),
          productionCountry: dto.productionCountry?.trim() || null,
          ageRating: dto.ageRating?.trim() || null,
          ageRatingSystem: dto.ageRatingSystem?.trim() || null,
          director: dto.director?.trim() || null,
          status: initialStatus,
          publishedAt: isInitialPublish ? new Date() : null,
        })
        .returning({ id: movies.id });

      const newMovieId = created!.id;

      if (uniqueGenreIds.length > 0) {
        await tx
          .insert(movieGenres)
          .values(uniqueGenreIds.map((genreId) => ({ movieId: newMovieId, genreId })));
      }

      if (normalizedMedia.length > 0) {
        await tx.insert(movieMedia).values(
          normalizedMedia.map((item) => ({
            movieId: newMovieId,
            ...item,
          })),
        );
      }

      if (dto.castAndCrew && dto.castAndCrew.length > 0) {
        await this.castCrewService.replaceForMovie(tx, newMovieId, dto.castAndCrew);
      }

      return newMovieId;
    });

    const detail = await this.getMovieById(movieId);

    await this.auditService.record({
      actorUserId,
      action: 'MOVIE_CREATED',
      resourceType: 'movie',
      resourceId: movieId,
      afterState: {
        title: detail.title,
        slug: detail.slug,
        status: detail.status,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    this.catalogueCache.invalidateAll();

    return detail;
  }

  async updateMovie(
    movieId: string,
    dto: UpdateMovieDto,
    actorUserId: string,
    meta: AuditMeta,
  ): Promise<AdminMovieDetailDto> {
    const db = this.databaseService.getClient();
    const [existing] = await db.select().from(movies).where(eq(movies.id, movieId)).limit(1);
    if (!existing) {
      throw new NotFoundException('Movie not found.');
    }

    const nextSlug = dto.slug !== undefined ? dto.slug.trim().toLowerCase() : existing.slug;
    if (nextSlug !== existing.slug) {
      const [slugConflict] = await db
        .select({ id: movies.id })
        .from(movies)
        .where(
          and(sql`${movies.id} <> ${movieId}`, sql`lower(${movies.slug}) = lower(${nextSlug})`),
        )
        .limit(1);
      if (slugConflict) {
        throw new ConflictException('Another movie already uses this slug.');
      }
    }

    const nextRelease =
      dto.releaseDate !== undefined ? dto.releaseDate || null : existing.releaseDate;
    const nextEnd = dto.endDate !== undefined ? dto.endDate || null : existing.endDate;
    if (nextRelease && nextEnd && nextEnd < nextRelease) {
      throw new BadRequestException('End date cannot be earlier than release date.');
    }

    const uniqueGenreIds = dto.genreIds !== undefined ? Array.from(new Set(dto.genreIds)) : null;
    if (uniqueGenreIds && uniqueGenreIds.length > 0) {
      const foundGenres = await db
        .select({ id: genres.id })
        .from(genres)
        .where(inArray(genres.id, uniqueGenreIds));
      if (foundGenres.length !== uniqueGenreIds.length) {
        throw new BadRequestException('One or more selected genres do not exist.');
      }
    }

    const normalizedMedia =
      dto.media !== undefined ? this.movieMediaService.normalizeMediaItems(dto.media) : null;

    await db.transaction(async (tx) => {
      await tx
        .update(movies)
        .set({
          title: dto.title !== undefined ? dto.title.trim() : existing.title,
          originalTitle:
            dto.originalTitle !== undefined
              ? dto.originalTitle.trim() || null
              : existing.originalTitle,
          slug: nextSlug,
          description:
            dto.description !== undefined ? dto.description.trim() || null : existing.description,
          fullSynopsis:
            dto.fullSynopsis !== undefined
              ? dto.fullSynopsis.trim() || null
              : existing.fullSynopsis,
          durationMinutes: dto.durationMinutes ?? existing.durationMinutes,
          releaseDate: nextRelease,
          endDate: nextEnd,
          language: dto.language !== undefined ? dto.language.trim() : existing.language,
          supportedLanguages:
            dto.audioLanguages !== undefined
              ? Array.from(new Set(dto.audioLanguages.map((l) => l.trim()).filter(Boolean)))
              : existing.supportedLanguages,
          subtitleLanguages:
            dto.subtitleLanguages !== undefined
              ? Array.from(new Set(dto.subtitleLanguages.map((l) => l.trim()).filter(Boolean)))
              : existing.subtitleLanguages,
          productionCountry:
            dto.productionCountry !== undefined
              ? dto.productionCountry.trim() || null
              : existing.productionCountry,
          ageRating:
            dto.ageRating !== undefined ? dto.ageRating.trim() || null : existing.ageRating,
          ageRatingSystem:
            dto.ageRatingSystem !== undefined
              ? dto.ageRatingSystem.trim() || null
              : existing.ageRatingSystem,
          director: dto.director !== undefined ? dto.director.trim() || null : existing.director,
        })
        .where(eq(movies.id, movieId));

      if (uniqueGenreIds !== null) {
        await tx.delete(movieGenres).where(eq(movieGenres.movieId, movieId));
        if (uniqueGenreIds.length > 0) {
          await tx
            .insert(movieGenres)
            .values(uniqueGenreIds.map((genreId) => ({ movieId, genreId })));
        }
      }

      if (normalizedMedia !== null) {
        await tx.delete(movieMedia).where(eq(movieMedia.movieId, movieId));
        if (normalizedMedia.length > 0) {
          await tx.insert(movieMedia).values(
            normalizedMedia.map((item) => ({
              movieId,
              ...item,
            })),
          );
        }
      }

      if (dto.castAndCrew !== undefined) {
        await this.castCrewService.replaceForMovie(tx, movieId, dto.castAndCrew);
      }
    });

    const updated = await this.getMovieById(movieId);

    await this.auditService.record({
      actorUserId,
      action: 'MOVIE_UPDATED',
      resourceType: 'movie',
      resourceId: movieId,
      beforeState: {
        title: existing.title,
        slug: existing.slug,
        durationMinutes: existing.durationMinutes,
      },
      afterState: {
        title: updated.title,
        slug: updated.slug,
        durationMinutes: updated.durationMinutes,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    this.catalogueCache.invalidateAll();

    return updated;
  }

  async updateMovieStatus(
    movieId: string,
    dto: UpdateMovieStatusDto,
    actorUserId: string,
    meta: AuditMeta,
  ): Promise<AdminMovieDetailDto> {
    const db = this.databaseService.getClient();
    const [existing] = await db.select().from(movies).where(eq(movies.id, movieId)).limit(1);
    if (!existing) {
      throw new NotFoundException('Movie not found.');
    }

    const currentStatus = existing.status as MovieStatusValue;
    if (dto.status === currentStatus) {
      return this.getMovieById(movieId);
    }

    const allowedNext = ALLOWED_MOVIE_TRANSITIONS[currentStatus] ?? [];
    if (!allowedNext.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid movie status transition from ${currentStatus} to ${dto.status}.`,
      );
    }

    const now = new Date();
    const isPublishing = ['PUBLISHED', 'COMING_SOON', 'NOW_SHOWING'].includes(dto.status);

    await db
      .update(movies)
      .set({
        status: dto.status,
        publishedAt: isPublishing ? (existing.publishedAt ?? now) : existing.publishedAt,
        archivedAt:
          dto.status === 'ARCHIVED' ? now : dto.status === 'DRAFT' ? null : existing.archivedAt,
      })
      .where(eq(movies.id, movieId));

    const updated = await this.getMovieById(movieId);

    const auditAction =
      dto.status === 'ARCHIVED'
        ? 'MOVIE_ARCHIVED'
        : isPublishing
          ? 'MOVIE_PUBLISHED'
          : 'MOVIE_STATUS_UPDATED';

    await this.auditService.record({
      actorUserId,
      action: auditAction,
      resourceType: 'movie',
      resourceId: movieId,
      beforeState: { status: currentStatus },
      afterState: { status: dto.status },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    this.catalogueCache.invalidateAll();

    if (
      isPublishing ||
      dto.status === 'ARCHIVED' ||
      dto.status === 'ENDED' ||
      dto.status === 'DRAFT'
    ) {
      this.realtimePublisher.publishImmediate({
        eventType: isPublishing ? 'movie.published' : 'movie.unpublished',
        aggregateType: 'MOVIE',
        aggregateId: movieId,
        targetRooms: [RealtimeRoomBuilder.adminGlobal()],
        payload: {
          movieId,
          title: updated.title,
          slug: updated.slug,
          previousStatus: currentStatus,
          status: dto.status,
        },
      });
    }

    return updated;
  }

  private mapMovieSummary(
    row: typeof movies.$inferSelect,
    movieGenresList: Array<{ id: string; name: string; slug: string }>,
    mediaList: Array<typeof movieMedia.$inferSelect>,
    assignedBranchCount: number,
    showtimeCount: number,
  ): AdminMovieSummaryDto {
    const poster = mediaList.find((m) => m.mediaType === 'POSTER') ?? null;
    const backdrop =
      mediaList.find((m) => m.mediaType === 'BACKDROP' || m.mediaType === 'BANNER') ?? null;
    const trailer = mediaList.find((m) => m.mediaType === 'TRAILER') ?? null;

    return {
      id: row.id,
      title: row.title,
      originalTitle: row.originalTitle ?? null,
      slug: row.slug,
      description: row.description ?? null,
      durationMinutes: row.durationMinutes,
      releaseDate: row.releaseDate ?? null,
      endDate: row.endDate ?? null,
      language: row.language,
      audioLanguages: row.supportedLanguages ?? [],
      subtitleLanguages: row.subtitleLanguages ?? [],
      productionCountry: row.productionCountry ?? null,
      ageRating: row.ageRating ?? null,
      ageRatingSystem: row.ageRatingSystem ?? null,
      director: row.director ?? null,
      status: row.status as MovieStatusValue,
      posterUrl: poster?.url ?? null,
      backdropUrl: backdrop?.url ?? null,
      trailerUrl: trailer?.url ?? null,
      genres: movieGenresList,
      assignedBranchCount,
      showtimeCount,
      publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
      archivedAt: row.archivedAt ? row.archivedAt.toISOString() : null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    };
  }
}
