import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  branches,
  count,
  eq,
  inArray,
  movieBranches,
  movies,
  showtimes,
} from '@scenovix/database';
import type { BranchMovieStatusValue, MovieBranchAssignmentDto } from '@scenovix/shared';

import { DatabaseService } from '../../../database/database.service';
import { AuditService } from '../../audit/audit.service';
import { CatalogueCacheService } from '../../catalogue-cache/catalogue-cache.service';
import type { UpdateMovieBranchesDto } from './dto/movie-branches.dto';

interface AuditMeta {
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class MovieBranchesService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditService: AuditService,
    private readonly catalogueCache: CatalogueCacheService,
  ) {}

  async getMovieBranchAssignments(movieId: string): Promise<{
    movieId: string;
    movieTitle: string;
    branches: Array<{
      branchId: string;
      branchName: string;
      branchCode: string;
      branchLifecycleStatus: string;
      timezone: string;
      currency: string;
      assigned: boolean;
      assignment: MovieBranchAssignmentDto | null;
      showtimeCount: number;
      upcomingShowtimeCount: number;
    }>;
  }> {
    const db = this.databaseService.getClient();

    const [movie] = await db
      .select({ id: movies.id, title: movies.title })
      .from(movies)
      .where(eq(movies.id, movieId))
      .limit(1);
    if (!movie) {
      throw new NotFoundException('Movie not found.');
    }

    const now = new Date();
    const [allBranches, assignmentRows, totalShowtimeRows, upcomingShowtimeRows] =
      await Promise.all([
        db.select().from(branches).orderBy(asc(branches.name)),
        db.select().from(movieBranches).where(eq(movieBranches.movieId, movieId)),
        db
          .select({ branchId: showtimes.branchId, total: count() })
          .from(showtimes)
          .where(eq(showtimes.movieId, movieId))
          .groupBy(showtimes.branchId),
        db
          .select({ branchId: showtimes.branchId, total: count() })
          .from(showtimes)
          .where(
            and(
              eq(showtimes.movieId, movieId),
              inArray(showtimes.status, ['DRAFT', 'SCHEDULED', 'PUBLISHED', 'ACTIVE']),
            ),
          )
          .groupBy(showtimes.branchId),
      ]);

    const assignmentMap = new Map(assignmentRows.map((row) => [row.branchId, row]));
    const totalShowtimeMap = new Map(
      totalShowtimeRows.map((row) => [row.branchId, Number(row.total)]),
    );
    const upcomingShowtimeMap = new Map(
      upcomingShowtimeRows.map((row) => [row.branchId, Number(row.total)]),
    );

    void now;

    return {
      movieId: movie.id,
      movieTitle: movie.title,
      branches: allBranches.map((branch) => {
        const assignment = assignmentMap.get(branch.id);
        const totalShowtimes = totalShowtimeMap.get(branch.id) ?? 0;
        const upcomingShowtimes = upcomingShowtimeMap.get(branch.id) ?? 0;

        return {
          branchId: branch.id,
          branchName: branch.name,
          branchCode: branch.code,
          branchLifecycleStatus: branch.status,
          timezone: branch.timezone,
          currency: branch.currency,
          assigned: Boolean(assignment && assignment.isAvailable),
          showtimeCount: totalShowtimes,
          upcomingShowtimeCount: upcomingShowtimes,
          assignment: assignment
            ? {
                id: assignment.id,
                movieId: assignment.movieId,
                branchId: assignment.branchId,
                branchName: branch.name,
                branchCode: branch.code,
                branchStatusLifecycle: branch.status,
                timezone: branch.timezone,
                currency: branch.currency,
                isAvailable: assignment.isAvailable,
                branchStatus: assignment.branchStatus as BranchMovieStatusValue,
                availableFrom: assignment.availableFrom
                  ? assignment.availableFrom.toISOString()
                  : null,
                availableUntil: assignment.availableUntil
                  ? assignment.availableUntil.toISOString()
                  : null,
                showtimeCount: totalShowtimes,
                upcomingShowtimeCount: upcomingShowtimes,
                createdAt: assignment.createdAt.toISOString(),
                updatedAt: assignment.updatedAt.toISOString(),
              }
            : null,
        };
      }),
    };
  }

  async updateMovieBranchAssignments(
    movieId: string,
    dto: UpdateMovieBranchesDto,
    actorUserId: string,
    meta: AuditMeta,
  ) {
    const db = this.databaseService.getClient();

    const [movie] = await db.select().from(movies).where(eq(movies.id, movieId)).limit(1);
    if (!movie) {
      throw new NotFoundException('Movie not found.');
    }

    const branchIds = dto.assignments.map((item) => item.branchId);
    const uniqueBranchIds = Array.from(new Set(branchIds));
    if (uniqueBranchIds.length !== branchIds.length) {
      throw new BadRequestException('Duplicate branchId entries are not allowed.');
    }

    if (uniqueBranchIds.length > 0) {
      const existingBranches = await db
        .select({ id: branches.id })
        .from(branches)
        .where(inArray(branches.id, uniqueBranchIds));
      if (existingBranches.length !== uniqueBranchIds.length) {
        throw new NotFoundException('One or more specified branches do not exist.');
      }
    }

    for (const item of dto.assignments) {
      if (item.availableFrom && item.availableUntil) {
        if (new Date(item.availableUntil) <= new Date(item.availableFrom)) {
          throw new BadRequestException(
            'availableUntil must be strictly later than availableFrom.',
          );
        }
      }
    }

    const beforeRows = await db
      .select()
      .from(movieBranches)
      .where(eq(movieBranches.movieId, movieId));

    await db.transaction(async (tx) => {
      const incomingMap = new Map(dto.assignments.map((item) => [item.branchId, item]));
      const existingRows = await tx
        .select()
        .from(movieBranches)
        .where(eq(movieBranches.movieId, movieId));
      const existingMap = new Map(existingRows.map((row) => [row.branchId, row]));

      // Mark omitted existing assignments as unavailable (ENDED) while preserving historical showtimes.
      for (const existing of existingRows) {
        if (!incomingMap.has(existing.branchId)) {
          await tx
            .update(movieBranches)
            .set({
              isAvailable: false,
              branchStatus: 'ENDED',
            })
            .where(eq(movieBranches.id, existing.id));
        }
      }

      for (const item of dto.assignments) {
        const effectiveAvailable =
          item.isAvailable && item.branchStatus !== 'PAUSED' && item.branchStatus !== 'ENDED';
        const availableFrom = item.availableFrom ? new Date(item.availableFrom) : null;
        const availableUntil = item.availableUntil ? new Date(item.availableUntil) : null;
        const existing = existingMap.get(item.branchId);

        if (existing) {
          await tx
            .update(movieBranches)
            .set({
              isAvailable: effectiveAvailable,
              branchStatus: item.branchStatus,
              availableFrom,
              availableUntil,
            })
            .where(eq(movieBranches.id, existing.id));
        } else {
          await tx.insert(movieBranches).values({
            movieId,
            branchId: item.branchId,
            isAvailable: effectiveAvailable,
            branchStatus: item.branchStatus,
            availableFrom,
            availableUntil,
          });
        }
      }
    });

    const afterState = await this.getMovieBranchAssignments(movieId);

    await this.auditService.record({
      actorUserId,
      action: 'MOVIE_BRANCH_AVAILABILITY_UPDATED',
      resourceType: 'movie',
      resourceId: movieId,
      beforeState: {
        assignments: beforeRows.map((r) => ({
          branchId: r.branchId,
          isAvailable: r.isAvailable,
          branchStatus: r.branchStatus,
        })),
      },
      afterState: {
        assignments: dto.assignments,
      },
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    });

    this.catalogueCache.invalidateAll();

    return afterState;
  }
}
