import { expect, test } from '@playwright/test';
import type {
  AdminMovieDetailDto,
  AdminShowtimeDetailDto,
  GenreDto,
  PublicMovieDetailDto,
  ShowtimeAvailabilityCheckDto,
} from '@scenovix/shared';

const ADMIN_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'superadmin@scenovix.local',
  phone: null,
  status: 'ACTIVE',
  firstName: 'Root',
  lastName: 'Admin',
  displayName: 'Root Admin',
  emailVerifiedAt: '2026-01-01T00:00:00.000Z',
  roles: ['SUPER_ADMIN'],
  permissions: [
    'branch.view',
    'cinema.view',
    'seating.view',
    'movie.create',
    'movie.view',
    'movie.update',
    'movie.delete',
    'showtime.create',
    'showtime.update',
    'showtime.manage',
    'report.view',
    'settings.view',
  ],
  assignedBranches: [],
  sessionId: '22222222-2222-4222-8222-222222222222',
  portal: 'ADMIN',
};

const BRANCH_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const CINEMA_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const SCREEN_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
const GENRE_ID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
const MOVIE_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
const SHOWTIME_ID = 'ffffffff-ffff-4fff-8fff-fffffffffff1';
const LAYOUT_V1_ID = '99999999-9999-4999-8999-999999999991';
const STD_CAT_ID = '88888888-8888-4888-8888-888888888881';

test.describe('Phase 6 Movies, Branch Availability, Showtimes Calendar & Customer Catalogue UI Flows', () => {
  test('creates & edits movies, configures branch availability, schedules a showtime cleanly, filters calendar, and browses public catalogue', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await page
      .context()
      .addCookies([{ name: 'scenovix_csrf_token', value: 'csrf', domain: 'localhost', path: '/' }]);

    const genresState: GenreDto[] = [
      {
        id: GENRE_ID,
        name: 'Sci-Fi',
        slug: 'sci-fi',
        description: 'Speculative futures',
        isActive: true,
        archivedAt: null,
        movieCount: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    let movieState: AdminMovieDetailDto | null = null;
    let branchAssigned = false;
    let showtimeState: AdminShowtimeDetailDto | null = null;

    await page.route(/\/api\/v1\/auth\/admin\/refresh$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            accessToken: 'mock-admin-access-token',
            expiresInSeconds: 600,
            user: ADMIN_USER,
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/genres(\?.*)?$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: genresState,
            meta: { page: 1, limit: 100, totalItems: genresState.length, totalPages: 1 },
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/branches(\?.*)?$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: BRANCH_ID,
                name: 'New York Flagship',
                code: 'NYC-01',
                slug: 'nyc-flagship',
                city: 'New York',
                country: 'US',
                timezone: 'America/New_York',
                currency: 'USD',
                status: 'ACTIVE',
                employeeCount: 2,
                cinemaCount: 1,
                screenCount: 1,
                createdAt: '2026-01-01T00:00:00.000Z',
              },
            ],
            meta: { page: 1, limit: 100, totalItems: 1, totalPages: 1 },
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/cinemas(\?.*)?$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: CINEMA_ID,
                branchId: BRANCH_ID,
                branchName: 'New York Flagship',
                branchCode: 'NYC-01',
                name: 'Hall Manhattan',
                code: 'MAN-1',
                locationWithinBranch: 'Level 2',
                description: null,
                status: 'ACTIVE',
                screenCount: 1,
                totalCapacity: 120,
                createdAt: '2026-01-01T00:00:00.000Z',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ],
            meta: { page: 1, limit: 100, totalItems: 1, totalPages: 1 },
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/screens(\?.*)?$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: SCREEN_ID,
                branchId: BRANCH_ID,
                branchName: 'New York Flagship',
                branchCode: 'NYC-01',
                cinemaId: CINEMA_ID,
                cinemaName: 'Hall Manhattan',
                cinemaCode: 'MAN-1',
                name: 'Screen 1 IMAX',
                code: 'SCR-01',
                screenNumber: 1,
                screenType: 'IMAX',
                customTypeLabel: null,
                description: null,
                orientation: 'CURVED',
                screenWidth: '20.000',
                screenHeight: '11.000',
                defaultTurnaroundMinutes: 20,
                status: 'ACTIVE',
                totalCapacity: 120,
                publishedVersionNumber: 1,
                hasDraft: false,
                createdAt: '2026-01-01T00:00:00.000Z',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ],
            meta: { page: 1, limit: 100, totalItems: 1, totalPages: 1 },
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/seat-categories(\?.*)?$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: STD_CAT_ID,
              code: 'STANDARD',
              name: 'Standard',
              categoryType: 'STANDARD',
              description: null,
              colorHex: '#64748b',
              basePriceMultiplier: '1.00',
              isAccessibleDefault: false,
              isSellable: true,
              isActive: true,
              displayOrder: 0,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
        }),
      });
    });

    await page.route(new RegExp(`/api/v1/admin/movies/${MOVIE_ID}/branches$`), async (route) => {
      if (route.request().method() === 'PUT') {
        const payload = route.request().postDataJSON() as {
          assignments: Array<{ branchId: string; isAvailable: boolean; branchStatus: string }>;
        };
        branchAssigned = payload.assignments.some((a) => a.branchId === BRANCH_ID && a.isAvailable);
        if (movieState) {
          movieState = {
            ...movieState,
            assignedBranchCount: branchAssigned ? 1 : 0,
          };
        }
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            movieId: MOVIE_ID,
            movieTitle: movieState?.title ?? 'Solaris Horizon',
            branches: [
              {
                branchId: BRANCH_ID,
                branchName: 'New York Flagship',
                branchCode: 'NYC-01',
                branchLifecycleStatus: 'ACTIVE',
                timezone: 'America/New_York',
                currency: 'USD',
                assigned: branchAssigned,
                showtimeCount: showtimeState ? 1 : 0,
                upcomingShowtimeCount: showtimeState ? 1 : 0,
                assignment: branchAssigned
                  ? {
                      id: '77777777-7777-4777-8777-777777777771',
                      movieId: MOVIE_ID,
                      branchId: BRANCH_ID,
                      branchName: 'New York Flagship',
                      branchCode: 'NYC-01',
                      branchStatusLifecycle: 'ACTIVE',
                      timezone: 'America/New_York',
                      currency: 'USD',
                      isAvailable: true,
                      branchStatus: 'PUBLISHED',
                      availableFrom: null,
                      availableUntil: null,
                      showtimeCount: 0,
                      upcomingShowtimeCount: 0,
                      createdAt: '2026-01-01T00:00:00.000Z',
                      updatedAt: '2026-01-01T00:00:00.000Z',
                    }
                  : null,
              },
            ],
          },
        }),
      });
    });

    await page.route(new RegExp(`/api/v1/admin/movies/${MOVIE_ID}$`), async (route) => {
      if (route.request().method() === 'PATCH' && movieState) {
        const body = route.request().postDataJSON() as { title?: string; description?: string };
        movieState = {
          ...movieState,
          title: body.title ?? movieState.title,
          description: body.description ?? movieState.description,
        };
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: movieState }),
      });
    });

    await page.route(/\/api\/v1\/admin\/movies(\?.*)?$/, async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON() as {
          title: string;
          slug: string;
          durationMinutes: number;
          language: string;
          status: 'NOW_SHOWING' | 'PUBLISHED' | 'DRAFT' | 'COMING_SOON';
        };
        movieState = {
          id: MOVIE_ID,
          title: body.title,
          originalTitle: body.title,
          slug: body.slug,
          description: 'Deep space rescue epic.',
          fullSynopsis: 'Full synopsis for Solaris Horizon.',
          durationMinutes: body.durationMinutes,
          releaseDate: '2026-12-01',
          endDate: null,
          language: body.language,
          audioLanguages: [body.language],
          subtitleLanguages: ['English'],
          productionCountry: 'United States',
          ageRating: 'PG-13',
          ageRatingSystem: 'MPAA',
          director: 'Elena Vance',
          status: body.status,
          posterUrl: null,
          backdropUrl: null,
          trailerUrl: null,
          genres: [{ id: GENRE_ID, name: 'Sci-Fi', slug: 'sci-fi' }],
          assignedBranchCount: 0,
          showtimeCount: 0,
          publishedAt: '2026-01-01T00:00:00.000Z',
          archivedAt: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          media: [],
          castAndCrew: [],
          branchAssignments: [],
          allowedStatusTransitions: ['ARCHIVED'],
        };
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: movieState }),
        });
        return;
      }

      const items = movieState ? [movieState] : [];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items,
            meta: { page: 1, limit: 10, totalItems: items.length, totalPages: 1 },
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/showtimes\/availability(\?.*)?$/, async (route) => {
      const check: ShowtimeAvailabilityCheckDto = {
        isAvailable: true,
        reasons: [],
        movie: {
          id: MOVIE_ID,
          title: movieState?.title ?? 'Solaris Horizon Updated',
          durationMinutes: 135,
          status: 'NOW_SHOWING',
        },
        branch: {
          id: BRANCH_ID,
          name: 'New York Flagship',
          timezone: 'America/New_York',
          currency: 'USD',
          status: 'ACTIVE',
          movieAssigned: true,
          branchMovieStatus: 'PUBLISHED',
        },
        cinema: { id: CINEMA_ID, name: 'Hall Manhattan', status: 'ACTIVE' },
        screen: {
          id: SCREEN_ID,
          name: 'Screen 1 IMAX',
          status: 'ACTIVE',
          defaultTurnaroundMinutes: 20,
        },
        publishedLayoutVersion: {
          id: LAYOUT_V1_ID,
          versionNumber: 1,
          name: 'Main Layout v1',
          totalCapacity: 120,
          publishedAt: '2026-01-01T00:00:00.000Z',
        },
        computedWindow: {
          startTime: '2026-12-15T23:00:00.000Z',
          endTime: '2026-12-16T01:15:00.000Z',
          turnaroundEndsAt: '2026-12-16T01:35:00.000Z',
          turnaroundMinutes: 20,
          localDate: '2026-12-15',
          localStartTime: '18:00',
          localEndTime: '20:15',
        },
        conflicts: [],
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: check }),
      });
    });

    await page.route(/\/api\/v1\/admin\/showtimes\/calendar(\?.*)?$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            view: 'week',
            rangeStart: '2026-12-13T00:00:00.000Z',
            rangeEnd: '2026-12-20T23:59:59.000Z',
            items: showtimeState ? [showtimeState] : [],
          },
        }),
      });
    });

    await page.route(new RegExp(`/api/v1/admin/showtimes/${SHOWTIME_ID}$`), async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: showtimeState }),
      });
    });

    await page.route(/\/api\/v1\/admin\/showtimes(\?.*)?$/, async (route) => {
      if (route.request().method() === 'POST') {
        const todayStr = new Date().toISOString().slice(0, 10);
        showtimeState = {
          id: SHOWTIME_ID,
          movieId: MOVIE_ID,
          movieTitle: movieState?.title ?? 'Solaris Horizon Updated',
          movieSlug: 'solaris-horizon',
          movieDurationMinutes: 135,
          moviePosterUrl: null,
          branchId: BRANCH_ID,
          branchName: 'New York Flagship',
          branchCode: 'NYC-01',
          branchTimezone: 'America/New_York',
          cinemaId: CINEMA_ID,
          cinemaName: 'Hall Manhattan',
          cinemaCode: 'MAN-1',
          screenId: SCREEN_ID,
          screenName: 'Screen 1 IMAX',
          screenCode: 'SCR-01',
          screenType: 'IMAX',
          layoutVersionId: LAYOUT_V1_ID,
          layoutVersionNumber: 1,
          layoutVersionName: 'Main Layout v1',
          layoutTotalCapacity: 120,
          startTime: `${todayStr}T23:00:00.000Z`,
          endTime: `${todayStr}T23:55:00.000Z`,
          turnaroundEndsAt: `${todayStr}T23:59:00.000Z`,
          turnaroundMinutes: 20,
          localDate: todayStr,
          localStartTime: '18:00',
          localEndTime: '20:15',
          localTurnaroundEndsTime: '20:35',
          language: 'English',
          subtitleLanguage: null,
          basePrice: '15.00',
          pricingCurrency: 'USD',
          pricingPresetName: 'Evening IMAX',
          status: 'PUBLISHED',
          publishedAt: '2026-01-01T00:00:00.000Z',
          cancelledAt: null,
          cancellationReason: null,
          notes: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          allowedStatusTransitions: ['CANCELLED'],
          pricing: {
            basePrice: '15.00',
            currency: 'USD',
            presetName: 'Evening IMAX',
            rules: [],
          },
        };
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: showtimeState }),
        });
        return;
      }

      const items = showtimeState ? [showtimeState] : [];
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items,
            meta: { page: 1, limit: 20, totalItems: items.length, totalPages: 1 },
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/public\/genres$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [{ id: GENRE_ID, name: 'Sci-Fi', slug: 'sci-fi' }],
        }),
      });
    });

    await page.route(/\/api\/v1\/public\/branches$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: BRANCH_ID,
              name: 'New York Flagship',
              code: 'NYC-01',
              slug: 'nyc-flagship',
              city: 'New York',
              timezone: 'America/New_York',
              currency: 'USD',
            },
          ],
        }),
      });
    });

    await page.route(/\/api\/v1\/public\/movies\/solaris-horizon$/, async (route) => {
      const detail: PublicMovieDetailDto = {
        id: MOVIE_ID,
        title: movieState?.title ?? 'Solaris Horizon Updated',
        originalTitle: 'Solaris Horizon',
        slug: 'solaris-horizon',
        description: 'Deep space rescue epic.',
        fullSynopsis: 'Full synopsis for Solaris Horizon.',
        durationMinutes: 135,
        releaseDate: '2026-12-01',
        endDate: null,
        language: 'English',
        audioLanguages: ['English'],
        subtitleLanguages: ['English'],
        ageRating: 'PG-13',
        ageRatingSystem: 'MPAA',
        status: 'NOW_SHOWING',
        posterUrl: null,
        backdropUrl: null,
        trailerUrl: null,
        productionCountry: 'United States',
        director: 'Elena Vance',
        genres: [{ id: GENRE_ID, name: 'Sci-Fi', slug: 'sci-fi' }],
        availableBranchCount: 1,
        upcomingShowtimeCount: showtimeState ? 1 : 0,
        galleryImages: [],
        castAndCrew: [],
        branches: [
          {
            branchId: BRANCH_ID,
            branchName: 'New York Flagship',
            branchCode: 'NYC-01',
            branchSlug: 'nyc-flagship',
            city: 'New York',
            timezone: 'America/New_York',
            currency: 'USD',
            availableFrom: null,
            availableUntil: null,
          },
        ],
        showtimes: showtimeState
          ? [
              {
                id: SHOWTIME_ID,
                movieId: MOVIE_ID,
                branchId: BRANCH_ID,
                branchName: 'New York Flagship',
                branchSlug: 'nyc-flagship',
                branchCity: 'New York',
                branchTimezone: 'America/New_York',
                cinemaId: CINEMA_ID,
                cinemaName: 'Hall Manhattan',
                screenId: SCREEN_ID,
                screenName: 'Screen 1 IMAX',
                screenType: 'IMAX',
                layoutVersionId: LAYOUT_V1_ID,
                layoutTotalCapacity: 120,
                startTime: showtimeState.startTime,
                endTime: showtimeState.endTime,
                localDate: showtimeState.localDate,
                localStartTime: '18:00',
                localEndTime: '20:15',
                language: 'English',
                subtitleLanguage: null,
                basePrice: '15.00',
                pricingCurrency: 'USD',
                status: 'PUBLISHED',
              },
            ]
          : [],
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: detail }),
      });
    });

    await page.route(
      /\/api\/v1\/public\/movies(\/now-showing|\/coming-soon)?(\?.*)?$/,
      async (route) => {
        const items = movieState ? [movieState] : [];
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              items,
              meta: { page: 1, limit: 12, totalItems: items.length, totalPages: 1 },
            },
          }),
        });
      },
    );

    // 1. Create Movie (/admin/movies/new)
    await page.goto('/admin/movies/new');
    await expect(page.getByRole('heading', { name: 'Add Movie' })).toBeVisible();
    await page.getByLabel('Movie Title').fill('Solaris Horizon');
    await page.getByLabel('Duration (Minutes)').fill('135');
    await page.getByLabel('Initial Publication Status').selectOption('NOW_SHOWING');
    await page.getByRole('button', { name: 'Sci-Fi' }).click();
    await page.getByRole('button', { name: 'Create Movie' }).click();

    await expect(page).toHaveURL(new RegExp(`/admin/movies/${MOVIE_ID}$`), { timeout: 25_000 });
    await expect(page.getByRole('heading', { name: 'Solaris Horizon' })).toBeVisible({
      timeout: 15_000,
    });

    // 2. Edit Movie (/admin/movies/[movieId]/edit)
    await page.goto(`/admin/movies/${MOVIE_ID}/edit`);
    await page.getByLabel('Movie Title').fill('Solaris Horizon Updated');
    await page.getByRole('button', { name: 'Save Movie Changes' }).click();
    await expect(page).toHaveURL(new RegExp(`/admin/movies/${MOVIE_ID}$`), { timeout: 25_000 });
    await expect(page.getByText('Solaris Horizon Updated').first()).toBeVisible();

    // 3. Assign Branch Availability (/admin/movies/[movieId]/branches)
    await page.goto(`/admin/movies/${MOVIE_ID}/branches`);
    await page.getByLabel('Available at this branch').check();
    await page.getByRole('button', { name: 'Save Branch Assignments' }).click();
    await expect(page.getByText('Branch availability saved')).toBeVisible();

    // 4. Guided Showtime Creation (/admin/showtimes/new)
    await page.goto('/admin/showtimes/new');
    await page.getByLabel('1. Select Movie').selectOption(MOVIE_ID);
    await page.getByLabel('2. Select Branch').selectOption(BRANCH_ID);
    await page.getByLabel('3. Select Cinema').selectOption(CINEMA_ID);
    await page.getByLabel('4. Select Screen').selectOption(SCREEN_ID);
    await expect(page.getByText('Screen Available & Ready to Schedule')).toBeVisible({
      timeout: 15_000,
    });
    await page.getByLabel('Base Ticket Price (USD)').fill('15.00');
    await page.getByRole('button', { name: '10. Confirm & Create Showtime' }).click();

    await expect(page).toHaveURL(new RegExp(`/admin/showtimes/${SHOWTIME_ID}$`), {
      timeout: 25_000,
    });
    await expect(page.getByText('Version v1 · Main Layout v1')).toBeVisible({ timeout: 15_000 });

    // 5. Showtime Calendar Filters (/admin/showtimes/calendar)
    await page.goto('/admin/showtimes/calendar');
    await expect(page.getByRole('link', { name: /Solaris Horizon Updated/ })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByLabel('Calendar branch filter').selectOption(BRANCH_ID);
    await expect(page.getByText('18:00 – 20:15')).toBeVisible();

    // 6. Customer Public Catalogue & Movie Details (/movies & /movies/solaris-horizon)
    await page.goto('/movies');
    await expect(page.getByRole('heading', { name: 'Cinema Movie Catalogue' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('Solaris Horizon Updated').first()).toBeVisible();

    await page.getByText('Solaris Horizon Updated').first().click();
    await expect(page).toHaveURL(/\/movies\/solaris-horizon$/, { timeout: 25_000 });
    await expect(page.getByText('Available Showtimes & Branches')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('18:00 – 20:15')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Choose Seats' })).toBeVisible();
  });
});
