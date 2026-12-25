import { Injectable, NotFoundException } from '@nestjs/common';
import {
  and,
  asc,
  branches,
  cinemas,
  count,
  desc,
  eq,
  genres,
  ilike,
  inArray,
  isNull,
  movieBranches,
  movieCast,
  movieGenres,
  movieMedia,
  movies,
  or,
  screenLayoutVersions,
  screens,
  seatHolds,
  showtimes,
  showtimeSeats,
} from '@scenovix/database';
import {
  type CastCreditTypeValue,
  type MovieMediaStorageProviderValue,
  type MovieMediaTypeValue,
  type MovieStatusValue,
  type PaginatedResponse,
  type PublicBranchDetailDto,
  type PublicBranchSummaryDto,
  type PublicMovieDetailDto,
  type PublicMovieSummaryDto,
  type PublicShowtimeDetailDto,
  type PublicShowtimeDto,
  type ShowtimeStatusValue,
  utcToBranchLocalParts,
} from '@scenovix/shared';

import { DatabaseService } from '../../database/database.service';
import { CatalogueCacheService } from '../catalogue-cache/catalogue-cache.service';
import type {
  ListPublicMoviesQueryDto,
  ListPublicShowtimesQueryDto,
} from './dto/public-catalogue.dto';

const PUBLIC_ELIGIBLE_MOVIE_STATUSES: MovieStatusValue[] = [
  'PUBLISHED',
  'COMING_SOON',
  'NOW_SHOWING',
];
const PUBLIC_BOOKABLE_SHOWTIME_STATUSES: ShowtimeStatusValue[] = ['PUBLISHED', 'ACTIVE'];

@Injectable()
export class PublicCatalogueService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly catalogueCache: CatalogueCacheService,
  ) {}

  async listPublicGenres(): Promise<Array<{ id: string; name: string; slug: string }>> {
    return this.catalogueCache.getOrSet('public:genres', async () => {
      const db = this.databaseService.getClient();
      return db
        .select({
          id: genres.id,
          name: genres.name,
          slug: genres.slug,
        })
        .from(genres)
        .where(eq(genres.isActive, true))
        .orderBy(asc(genres.name));
    });
  }

  async listPublicBranches(): Promise<PublicBranchSummaryDto[]> {
    return this.catalogueCache.getOrSet('public:branches:v2', async () => {
      const db = this.databaseService.getClient();
      const [branchRows, cinemaCounts, screenCounts] = await Promise.all([
        db.select().from(branches).where(eq(branches.status, 'ACTIVE')).orderBy(asc(branches.name)),
        db
          .select({ branchId: cinemas.branchId, total: count() })
          .from(cinemas)
          .where(eq(cinemas.status, 'ACTIVE'))
          .groupBy(cinemas.branchId),
        db
          .select({ branchId: screens.branchId, total: count() })
          .from(screens)
          .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
          .where(and(eq(screens.status, 'ACTIVE'), eq(cinemas.status, 'ACTIVE')))
          .groupBy(screens.branchId),
      ]);

      const cinemaMap = new Map(cinemaCounts.map((c) => [c.branchId, Number(c.total)]));
      const screenMap = new Map(screenCounts.map((s) => [s.branchId, Number(s.total)]));

      return branchRows.map((row) => ({
        id: row.id,
        name: row.name,
        code: row.code,
        slug: row.slug,
        city: row.city,
        area: row.area ?? null,
        country: row.country,
        address: row.address,
        openingTime: row.openingTime,
        closingTime: row.closingTime,
        operatingDays: row.operatingDays ?? [],
        timezone: row.timezone,
        currency: row.currency,
        cinemaCount: cinemaMap.get(row.id) ?? 0,
        screenCount: screenMap.get(row.id) ?? 0,
      }));
    });
  }

  async getPublicBranchBySlug(slug: string): Promise<PublicBranchDetailDto> {
    const normalizedSlug = slug.trim().toLowerCase();
    const db = this.databaseService.getClient();

    const [branch] = await db
      .select()
      .from(branches)
      .where(and(eq(branches.slug, normalizedSlug), eq(branches.status, 'ACTIVE')))
      .limit(1);

    if (!branch) {
      throw new NotFoundException('Cinema branch not found.');
    }

    const [activeCinemas, activeScreens, moviesPage, showtimesList] = await Promise.all([
      db
        .select()
        .from(cinemas)
        .where(and(eq(cinemas.branchId, branch.id), eq(cinemas.status, 'ACTIVE')))
        .orderBy(asc(cinemas.name)),
      db
        .select()
        .from(screens)
        .where(and(eq(screens.branchId, branch.id), eq(screens.status, 'ACTIVE')))
        .orderBy(asc(screens.screenNumber), asc(screens.name)),
      this.listPublicMovies({ branchId: branch.id, page: 1, limit: 48 }),
      this.listPublicShowtimes({ branchId: branch.id }),
    ]);

    const screensByCinema = new Map<
      string,
      Array<{ id: string; name: string; screenNumber: number; screenType: string }>
    >();
    for (const sc of activeScreens) {
      const list = screensByCinema.get(sc.cinemaId) ?? [];
      list.push({
        id: sc.id,
        name: sc.name,
        screenNumber: sc.screenNumber,
        screenType: sc.screenType,
      });
      screensByCinema.set(sc.cinemaId, list);
    }

    return {
      id: branch.id,
      name: branch.name,
      code: branch.code,
      slug: branch.slug,
      description: branch.description ?? null,
      city: branch.city,
      area: branch.area ?? null,
      country: branch.country,
      address: branch.address,
      postalCode: branch.postalCode ?? null,
      openingTime: branch.openingTime,
      closingTime: branch.closingTime,
      operatingDays: branch.operatingDays ?? [],
      timezone: branch.timezone,
      currency: branch.currency,
      cinemaCount: activeCinemas.length,
      screenCount: activeScreens.length,
      cinemas: activeCinemas.map((cinema) => ({
        id: cinema.id,
        name: cinema.name,
        code: cinema.code,
        locationWithinBranch: cinema.locationWithinBranch ?? null,
        screens: screensByCinema.get(cinema.id) ?? [],
      })),
      movies: moviesPage.items,
      showtimes: showtimesList,
    };
  }

  async listPublicMovies(
    query: ListPublicMoviesQueryDto,
  ): Promise<PaginatedResponse<PublicMovieSummaryDto>> {
    const cacheKey = `public:movies:${JSON.stringify(query)}`;
    return this.catalogueCache.getOrSet(cacheKey, async () => {
      const db = this.databaseService.getClient();
      const page = query.page ?? 1;
      const limit = query.limit ?? 12;
      const offset = (page - 1) * limit;

      const filters = [
        query.status
          ? eq(movies.status, query.status)
          : inArray(movies.status, PUBLIC_ELIGIBLE_MOVIE_STATUSES),
      ];

      if (query.language?.trim()) {
        filters.push(ilike(movies.language, `%${query.language.trim()}%`));
      }

      if (query.search?.trim()) {
        const pattern = `%${query.search.trim()}%`;
        filters.push(
          or(
            ilike(movies.title, pattern),
            ilike(movies.originalTitle, pattern),
            ilike(movies.director, pattern),
          )!,
        );
      }

      if (query.genreId || query.genreSlug?.trim()) {
        let resolvedGenreId = query.genreId;
        if (!resolvedGenreId && query.genreSlug?.trim()) {
          const [genreRow] = await db
            .select({ id: genres.id })
            .from(genres)
            .where(
              and(eq(genres.slug, query.genreSlug.trim().toLowerCase()), eq(genres.isActive, true)),
            )
            .limit(1);
          if (!genreRow) {
            return { items: [], meta: { page, limit, totalItems: 0, totalPages: 1 } };
          }
          resolvedGenreId = genreRow.id;
        }

        if (resolvedGenreId) {
          const matching = await db
            .select({ movieId: movieGenres.movieId })
            .from(movieGenres)
            .where(eq(movieGenres.genreId, resolvedGenreId));
          const ids = matching.map((m) => m.movieId);
          if (ids.length === 0) {
            return { items: [], meta: { page, limit, totalItems: 0, totalPages: 1 } };
          }
          filters.push(inArray(movies.id, ids));
        }
      }

      if (query.branchId) {
        const branchMovieRows = await db
          .select({ movieId: movieBranches.movieId })
          .from(movieBranches)
          .innerJoin(branches, eq(branches.id, movieBranches.branchId))
          .where(
            and(
              eq(movieBranches.branchId, query.branchId),
              eq(movieBranches.isAvailable, true),
              eq(movieBranches.branchStatus, 'PUBLISHED'),
              eq(branches.status, 'ACTIVE'),
            ),
          );
        const ids = branchMovieRows.map((row) => row.movieId);
        if (ids.length === 0) {
          return { items: [], meta: { page, limit, totalItems: 0, totalPages: 1 } };
        }
        filters.push(inArray(movies.id, ids));
      }

      const whereClause = and(...filters);

      const orderByClauses = (() => {
        switch (query.sort) {
          case 'release_asc':
            return [asc(movies.releaseDate), asc(movies.title)];
          case 'title_asc':
            return [asc(movies.title), desc(movies.createdAt)];
          case 'title_desc':
            return [desc(movies.title), desc(movies.createdAt)];
          default:
            return [desc(movies.releaseDate), desc(movies.createdAt)];
        }
      })();

      const [[totalRow], rows] = await Promise.all([
        db.select({ total: count() }).from(movies).where(whereClause),
        db
          .select()
          .from(movies)
          .where(whereClause)
          .orderBy(...orderByClauses)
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
      const [genreLinkRows, mediaRows, branchAssignRows, showtimeRows] = await Promise.all([
        db
          .select({
            movieId: movieGenres.movieId,
            id: genres.id,
            name: genres.name,
            slug: genres.slug,
          })
          .from(movieGenres)
          .innerJoin(genres, eq(genres.id, movieGenres.genreId))
          .where(and(inArray(movieGenres.movieId, movieIds), eq(genres.isActive, true)))
          .orderBy(asc(genres.name)),
        db
          .select()
          .from(movieMedia)
          .where(inArray(movieMedia.movieId, movieIds))
          .orderBy(desc(movieMedia.isPrimary), asc(movieMedia.displayOrder)),
        db
          .select({ movieId: movieBranches.movieId, total: count() })
          .from(movieBranches)
          .innerJoin(branches, eq(branches.id, movieBranches.branchId))
          .where(
            and(
              inArray(movieBranches.movieId, movieIds),
              eq(movieBranches.isAvailable, true),
              eq(movieBranches.branchStatus, 'PUBLISHED'),
              eq(branches.status, 'ACTIVE'),
            ),
          )
          .groupBy(movieBranches.movieId),
        db
          .select({ movieId: showtimes.movieId, total: count() })
          .from(showtimes)
          .innerJoin(branches, eq(branches.id, showtimes.branchId))
          .innerJoin(screens, eq(screens.id, showtimes.screenId))
          .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
          .where(
            and(
              inArray(showtimes.movieId, movieIds),
              inArray(showtimes.status, PUBLIC_BOOKABLE_SHOWTIME_STATUSES),
              eq(branches.status, 'ACTIVE'),
              eq(cinemas.status, 'ACTIVE'),
              eq(screens.status, 'ACTIVE'),
            ),
          )
          .groupBy(showtimes.movieId),
      ]);

      const genresMap = new Map<string, Array<{ id: string; name: string; slug: string }>>();
      for (const g of genreLinkRows) {
        const list = genresMap.get(g.movieId) ?? [];
        list.push({ id: g.id, name: g.name, slug: g.slug });
        genresMap.set(g.movieId, list);
      }

      const mediaMap = new Map<string, Array<typeof movieMedia.$inferSelect>>();
      for (const m of mediaRows) {
        const list = mediaMap.get(m.movieId) ?? [];
        list.push(m);
        mediaMap.set(m.movieId, list);
      }

      const branchCountMap = new Map(branchAssignRows.map((r) => [r.movieId, Number(r.total)]));
      const showtimeCountMap = new Map(showtimeRows.map((r) => [r.movieId, Number(r.total)]));

      return {
        items: rows.map((row) =>
          this.mapPublicMovieSummary(
            row,
            genresMap.get(row.id) ?? [],
            mediaMap.get(row.id) ?? [],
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
    });
  }

  async listNowShowing(query: ListPublicMoviesQueryDto) {
    return this.listPublicMovies({
      ...query,
      status: query.status ?? 'NOW_SHOWING',
    });
  }

  async listComingSoon(query: ListPublicMoviesQueryDto) {
    return this.listPublicMovies({
      ...query,
      status: 'COMING_SOON',
    });
  }

  async getPublicMovieBySlug(slug: string): Promise<PublicMovieDetailDto> {
    const normalizedSlug = slug.trim().toLowerCase();
    return this.catalogueCache.getOrSet(`public:movie:${normalizedSlug}`, async () => {
      const db = this.databaseService.getClient();
      const [movie] = await db
        .select()
        .from(movies)
        .where(
          and(
            eq(movies.slug, normalizedSlug),
            inArray(movies.status, PUBLIC_ELIGIBLE_MOVIE_STATUSES),
          ),
        )
        .limit(1);

      if (!movie) {
        throw new NotFoundException('Movie not found in public catalogue.');
      }

      const [genreLinkRows, mediaRows, castRows, branchRows, showtimesList] = await Promise.all([
        db
          .select({
            id: genres.id,
            name: genres.name,
            slug: genres.slug,
          })
          .from(movieGenres)
          .innerJoin(genres, eq(genres.id, movieGenres.genreId))
          .where(and(eq(movieGenres.movieId, movie.id), eq(genres.isActive, true)))
          .orderBy(asc(genres.name)),
        db
          .select()
          .from(movieMedia)
          .where(eq(movieMedia.movieId, movie.id))
          .orderBy(desc(movieMedia.isPrimary), asc(movieMedia.displayOrder)),
        db
          .select()
          .from(movieCast)
          .where(eq(movieCast.movieId, movie.id))
          .orderBy(asc(movieCast.billingOrder), asc(movieCast.createdAt)),
        db
          .select({
            branchId: branches.id,
            branchName: branches.name,
            branchCode: branches.code,
            branchSlug: branches.slug,
            city: branches.city,
            timezone: branches.timezone,
            currency: branches.currency,
            availableFrom: movieBranches.availableFrom,
            availableUntil: movieBranches.availableUntil,
          })
          .from(movieBranches)
          .innerJoin(branches, eq(branches.id, movieBranches.branchId))
          .where(
            and(
              eq(movieBranches.movieId, movie.id),
              eq(movieBranches.isAvailable, true),
              eq(movieBranches.branchStatus, 'PUBLISHED'),
              eq(branches.status, 'ACTIVE'),
            ),
          )
          .orderBy(asc(branches.name)),
        this.listPublicShowtimes({ movieId: movie.id }),
      ]);

      const summary = this.mapPublicMovieSummary(
        movie,
        genreLinkRows,
        mediaRows,
        branchRows.length,
        showtimesList.length,
      );

      const trailer = mediaRows.find((m) => m.mediaType === 'TRAILER') ?? null;
      const gallery = mediaRows.filter((m) => m.mediaType === 'GALLERY' || m.mediaType === 'STILL');

      return {
        ...summary,
        fullSynopsis: movie.fullSynopsis ?? null,
        productionCountry: movie.productionCountry ?? null,
        director: movie.director ?? null,
        trailerUrl: trailer?.url ?? null,
        galleryImages: gallery.map((m) => ({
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
        branches: branchRows.map((b) => ({
          branchId: b.branchId,
          branchName: b.branchName,
          branchCode: b.branchCode,
          branchSlug: b.branchSlug,
          city: b.city,
          timezone: b.timezone,
          currency: b.currency,
          availableFrom: b.availableFrom ? b.availableFrom.toISOString() : null,
          availableUntil: b.availableUntil ? b.availableUntil.toISOString() : null,
        })),
        showtimes: showtimesList,
      };
    });
  }

  async listPublicShowtimes(query: ListPublicShowtimesQueryDto): Promise<PublicShowtimeDto[]> {
    const cacheKey = `public:showtimes:${query.movieId ?? 'all'}:${query.branchId ?? 'all'}:${query.date ?? 'all'}:${query.language ?? 'all'}`;
    return this.catalogueCache.getOrSet(
      cacheKey,
      async () => {
        const db = this.databaseService.getClient();
        const dbNow = new Date();

        const filters = [
          inArray(showtimes.status, PUBLIC_BOOKABLE_SHOWTIME_STATUSES),
          inArray(movies.status, PUBLIC_ELIGIBLE_MOVIE_STATUSES),
          eq(branches.status, 'ACTIVE'),
          eq(cinemas.status, 'ACTIVE'),
          eq(screens.status, 'ACTIVE'),
          eq(movieBranches.isAvailable, true),
          eq(movieBranches.branchStatus, 'PUBLISHED'),
        ];

        if (query.movieId) {
          filters.push(eq(showtimes.movieId, query.movieId));
        }
        if (query.branchId) {
          filters.push(eq(showtimes.branchId, query.branchId));
        }
        if (query.language?.trim()) {
          filters.push(ilike(showtimes.language, `%${query.language.trim()}%`));
        }

        const rows = await db
          .select({
            showtime: showtimes,
            branchName: branches.name,
            branchSlug: branches.slug,
            branchCity: branches.city,
            branchTimezone: branches.timezone,
            cinemaId: cinemas.id,
            cinemaName: cinemas.name,
            screenName: screens.name,
            screenType: screens.screenType,
            layoutTotalCapacity: screenLayoutVersions.totalCapacity,
          })
          .from(showtimes)
          .innerJoin(movies, eq(movies.id, showtimes.movieId))
          .innerJoin(branches, eq(branches.id, showtimes.branchId))
          .innerJoin(screens, eq(screens.id, showtimes.screenId))
          .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
          .innerJoin(
            movieBranches,
            and(
              eq(movieBranches.movieId, showtimes.movieId),
              eq(movieBranches.branchId, showtimes.branchId),
            ),
          )
          .innerJoin(screenLayoutVersions, eq(screenLayoutVersions.id, showtimes.layoutVersionId))
          .where(and(...filters))
          .orderBy(asc(showtimes.startTime));

        const eligibleRows = rows.filter((row) => {
          if (row.showtime.endTime <= dbNow) {
            return false;
          }
          if (row.showtime.status === 'PUBLISHED' && row.showtime.startTime <= dbNow) {
            return false;
          }
          return true;
        });

        const showtimeIds = eligibleRows.map((r) => r.showtime.id);
        const liveAvailabilityMap = await this.computeLiveAvailableSeatCounts(showtimeIds, dbNow);

        const mapped = eligibleRows.map((row) => {
          const localStart = utcToBranchLocalParts(row.showtime.startTime, row.branchTimezone);
          const localEnd = utcToBranchLocalParts(row.showtime.endTime, row.branchTimezone);
          const liveAvailable = liveAvailabilityMap.get(row.showtime.id);
          return {
            id: row.showtime.id,
            movieId: row.showtime.movieId,
            branchId: row.showtime.branchId,
            branchName: row.branchName,
            branchSlug: row.branchSlug,
            branchCity: row.branchCity,
            branchTimezone: row.branchTimezone,
            cinemaId: row.cinemaId,
            cinemaName: row.cinemaName,
            screenId: row.showtime.screenId,
            screenName: row.screenName,
            screenType: row.screenType,
            layoutVersionId: row.showtime.layoutVersionId,
            layoutTotalCapacity: row.layoutTotalCapacity,
            startTime: row.showtime.startTime.toISOString(),
            endTime: row.showtime.endTime.toISOString(),
            localDate: localStart.localDate,
            localStartTime: localStart.localTime,
            localEndTime: localEnd.localTime,
            language: row.showtime.language,
            subtitleLanguage: row.showtime.subtitleLanguage ?? null,
            basePrice: row.showtime.basePrice ?? null,
            pricingCurrency: row.showtime.pricingCurrency ?? null,
            status: row.showtime.status as ShowtimeStatusValue,
            ...(liveAvailable !== undefined ? { availableSeats: liveAvailable } : {}),
          };
        });

        if (query.date) {
          return mapped.filter((item) => item.localDate === query.date);
        }

        return mapped;
      },
      10_000,
    );
  }

  async getPublicShowtimeDetail(showtimeId: string): Promise<PublicShowtimeDetailDto> {
    const db = this.databaseService.getClient();
    const dbNow = new Date();

    const [row] = await db
      .select({
        showtime: showtimes,
        movie: movies,
        branchName: branches.name,
        branchSlug: branches.slug,
        branchCity: branches.city,
        branchTimezone: branches.timezone,
        cinemaId: cinemas.id,
        cinemaName: cinemas.name,
        screenName: screens.name,
        screenType: screens.screenType,
        layoutTotalCapacity: screenLayoutVersions.totalCapacity,
      })
      .from(showtimes)
      .innerJoin(movies, eq(movies.id, showtimes.movieId))
      .innerJoin(branches, eq(branches.id, showtimes.branchId))
      .innerJoin(screens, eq(screens.id, showtimes.screenId))
      .innerJoin(cinemas, eq(cinemas.id, screens.cinemaId))
      .innerJoin(
        movieBranches,
        and(
          eq(movieBranches.movieId, showtimes.movieId),
          eq(movieBranches.branchId, showtimes.branchId),
        ),
      )
      .innerJoin(screenLayoutVersions, eq(screenLayoutVersions.id, showtimes.layoutVersionId))
      .where(
        and(
          eq(showtimes.id, showtimeId),
          inArray(showtimes.status, PUBLIC_BOOKABLE_SHOWTIME_STATUSES),
          inArray(movies.status, PUBLIC_ELIGIBLE_MOVIE_STATUSES),
          eq(branches.status, 'ACTIVE'),
          eq(cinemas.status, 'ACTIVE'),
          eq(screens.status, 'ACTIVE'),
          eq(movieBranches.isAvailable, true),
          eq(movieBranches.branchStatus, 'PUBLISHED'),
        ),
      )
      .limit(1);

    if (!row) {
      throw new NotFoundException('Showtime is not available or no longer published.');
    }

    const isExpired =
      row.showtime.endTime <= dbNow ||
      (row.showtime.status === 'PUBLISHED' && row.showtime.startTime <= dbNow);
    if (isExpired) {
      throw new NotFoundException('This showtime has already started or expired.');
    }

    const [mediaRows, invRows, activeHoldRows] = await Promise.all([
      db
        .select()
        .from(movieMedia)
        .where(eq(movieMedia.movieId, row.movie.id))
        .orderBy(desc(movieMedia.isPrimary), asc(movieMedia.displayOrder)),
      db
        .select({
          seatId: showtimeSeats.seatId,
          status: showtimeSeats.status,
        })
        .from(showtimeSeats)
        .where(eq(showtimeSeats.showtimeId, showtimeId)),
      db
        .select({
          seatId: seatHolds.seatId,
          status: seatHolds.status,
          expiresAt: seatHolds.expiresAt,
        })
        .from(seatHolds)
        .where(and(eq(seatHolds.showtimeId, showtimeId), isNull(seatHolds.releasedAt))),
    ]);

    const holdBySeatId = new Map(activeHoldRows.map((h) => [h.seatId, h]));
    let availableSeats = 0;
    let heldSeats = 0;
    let soldSeats = 0;
    let blockedSeats = 0;

    for (const inv of invRows) {
      const hold = holdBySeatId.get(inv.seatId);
      const isHoldUnexpired = Boolean(
        hold && hold.status === 'ACTIVE' && hold.expiresAt.getTime() > dbNow.getTime(),
      );
      if (inv.status === 'SOLD' || inv.status === 'BOOKED') {
        soldSeats += 1;
      } else if (inv.status === 'BLOCKED') {
        blockedSeats += 1;
      } else if (inv.status === 'HELD' && isHoldUnexpired) {
        heldSeats += 1;
      } else if (inv.status !== 'UNAVAILABLE') {
        availableSeats += 1;
      }
    }

    const inventoryInitialized = invRows.length > 0;
    const bookable = inventoryInitialized ? availableSeats > 0 : row.layoutTotalCapacity > 0;
    const poster = mediaRows.find((m) => m.mediaType === 'POSTER') ?? null;
    const backdrop =
      mediaRows.find((m) => m.mediaType === 'BACKDROP' || m.mediaType === 'BANNER') ?? null;

    const localStart = utcToBranchLocalParts(row.showtime.startTime, row.branchTimezone);
    const localEnd = utcToBranchLocalParts(row.showtime.endTime, row.branchTimezone);

    return {
      showtime: {
        id: row.showtime.id,
        movieId: row.showtime.movieId,
        branchId: row.showtime.branchId,
        branchName: row.branchName,
        branchSlug: row.branchSlug,
        branchCity: row.branchCity,
        branchTimezone: row.branchTimezone,
        cinemaId: row.cinemaId,
        cinemaName: row.cinemaName,
        screenId: row.showtime.screenId,
        screenName: row.screenName,
        screenType: row.screenType,
        layoutVersionId: row.showtime.layoutVersionId,
        layoutTotalCapacity: row.layoutTotalCapacity,
        startTime: row.showtime.startTime.toISOString(),
        endTime: row.showtime.endTime.toISOString(),
        localDate: localStart.localDate,
        localStartTime: localStart.localTime,
        localEndTime: localEnd.localTime,
        language: row.showtime.language,
        subtitleLanguage: row.showtime.subtitleLanguage ?? null,
        basePrice: row.showtime.basePrice ?? null,
        pricingCurrency: row.showtime.pricingCurrency ?? null,
        status: row.showtime.status as ShowtimeStatusValue,
        ...(inventoryInitialized ? { availableSeats } : {}),
      },
      movie: {
        id: row.movie.id,
        title: row.movie.title,
        slug: row.movie.slug,
        posterUrl: poster?.url ?? null,
        backdropUrl: backdrop?.url ?? null,
        durationMinutes: row.movie.durationMinutes,
        ageRating: row.movie.ageRating ?? null,
        language: row.movie.language,
        status: row.movie.status as MovieStatusValue,
      },
      availability: {
        inventoryInitialized,
        totalSeats: invRows.length,
        availableSeats,
        heldSeats,
        soldSeats,
        blockedSeats,
        bookable,
      },
    };
  }

  private async computeLiveAvailableSeatCounts(
    showtimeIds: string[],
    dbNow: Date,
  ): Promise<Map<string, number>> {
    const result = new Map<string, number>();
    if (showtimeIds.length === 0) {
      return result;
    }

    const db = this.databaseService.getClient();
    const [invRows, holdRows] = await Promise.all([
      db
        .select({
          showtimeId: showtimeSeats.showtimeId,
          seatId: showtimeSeats.seatId,
          status: showtimeSeats.status,
        })
        .from(showtimeSeats)
        .where(inArray(showtimeSeats.showtimeId, showtimeIds)),
      db
        .select({
          showtimeId: seatHolds.showtimeId,
          seatId: seatHolds.seatId,
          status: seatHolds.status,
          expiresAt: seatHolds.expiresAt,
        })
        .from(seatHolds)
        .where(and(inArray(seatHolds.showtimeId, showtimeIds), isNull(seatHolds.releasedAt))),
    ]);

    if (invRows.length === 0) {
      return result;
    }

    const activeHoldSet = new Set<string>();
    for (const hold of holdRows) {
      if (hold.status === 'ACTIVE' && hold.expiresAt.getTime() > dbNow.getTime()) {
        activeHoldSet.add(`${hold.showtimeId}:${hold.seatId}`);
      }
    }

    const initializedSet = new Set<string>();
    for (const inv of invRows) {
      initializedSet.add(inv.showtimeId);
      if (inv.status === 'AVAILABLE') {
        result.set(inv.showtimeId, (result.get(inv.showtimeId) ?? 0) + 1);
      } else if (inv.status === 'HELD' && !activeHoldSet.has(`${inv.showtimeId}:${inv.seatId}`)) {
        result.set(inv.showtimeId, (result.get(inv.showtimeId) ?? 0) + 1);
      }
    }

    for (const id of initializedSet) {
      if (!result.has(id)) {
        result.set(id, 0);
      }
    }

    return result;
  }

  private mapPublicMovieSummary(
    row: typeof movies.$inferSelect,
    movieGenresList: Array<{ id: string; name: string; slug: string }>,
    mediaList: Array<typeof movieMedia.$inferSelect>,
    availableBranchCount: number,
    upcomingShowtimeCount: number,
  ): PublicMovieSummaryDto {
    const poster = mediaList.find((m) => m.mediaType === 'POSTER') ?? null;
    const backdrop =
      mediaList.find((m) => m.mediaType === 'BACKDROP' || m.mediaType === 'BANNER') ?? null;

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
      ageRating: row.ageRating ?? null,
      ageRatingSystem: row.ageRatingSystem ?? null,
      status: row.status as MovieStatusValue,
      posterUrl: poster?.url ?? null,
      backdropUrl: backdrop?.url ?? null,
      genres: movieGenresList,
      availableBranchCount,
      upcomingShowtimeCount,
    };
  }
}
