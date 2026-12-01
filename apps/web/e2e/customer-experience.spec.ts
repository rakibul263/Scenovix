import { expect, test } from '@playwright/test';
import type {
  PublicBranchDetailDto,
  PublicBranchSummaryDto,
  PublicMovieDetailDto,
  PublicShowtimeDetailDto,
} from '@scenovix/shared';

const BRANCH_NYC_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const BRANCH_DHK_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
const MOVIE_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
const COMING_MOVIE_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2';
const SHOWTIME_NYC_ID = 'ffffffff-ffff-4fff-8fff-fffffffffff1';
const SHOWTIME_DHK_ID = 'ffffffff-ffff-4fff-8fff-fffffffffff2';

const NYC_BRANCH: PublicBranchSummaryDto = {
  id: BRANCH_NYC_ID,
  name: 'Manhattan Cinema Center',
  code: 'NYC-01',
  slug: 'manhattan-cinema-center',
  city: 'New York',
  area: 'Midtown',
  country: 'US',
  address: '200 Broadway',
  openingTime: '09:00:00',
  closingTime: '23:30:00',
  operatingDays: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
  timezone: 'America/New_York',
  currency: 'USD',
  cinemaCount: 2,
  screenCount: 4,
};

const DHK_BRANCH: PublicBranchSummaryDto = {
  id: BRANCH_DHK_ID,
  name: 'Dhaka Gulshan Plex',
  code: 'DHK-01',
  slug: 'dhaka-gulshan-plex',
  city: 'Dhaka',
  area: 'Gulshan 2',
  country: 'BD',
  address: '45 Gulshan Avenue',
  openingTime: '10:00:00',
  closingTime: '23:59:00',
  operatingDays: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
  timezone: 'Asia/Dhaka',
  currency: 'BDT',
  cinemaCount: 1,
  screenCount: 2,
};

const NOW_SHOWING_MOVIE = {
  id: MOVIE_ID,
  title: 'Eclipse Horizon',
  originalTitle: null,
  slug: 'eclipse-horizon',
  description: 'A mission beyond the outer rim.',
  durationMinutes: 142,
  releaseDate: '2026-11-20',
  endDate: null,
  language: 'English',
  audioLanguages: ['English'],
  subtitleLanguages: ['English'],
  ageRating: 'PG-13',
  ageRatingSystem: 'MPAA',
  status: 'NOW_SHOWING' as const,
  posterUrl: null,
  backdropUrl: null,
  genres: [{ id: '11111111-1111-4111-8111-111111111111', name: 'Sci-Fi', slug: 'sci-fi' }],
  availableBranchCount: 2,
  upcomingShowtimeCount: 2,
};

const COMING_SOON_MOVIE = {
  id: COMING_MOVIE_ID,
  title: 'Monsoon Echoes',
  originalTitle: null,
  slug: 'monsoon-echoes',
  description: 'Upcoming drama anthology.',
  durationMinutes: 118,
  releaseDate: '2026-12-25',
  endDate: null,
  language: 'Bengali',
  audioLanguages: ['Bengali'],
  subtitleLanguages: ['English'],
  ageRating: 'PG',
  ageRatingSystem: null,
  status: 'COMING_SOON' as const,
  posterUrl: null,
  backdropUrl: null,
  genres: [{ id: '22222222-2222-4222-8222-222222222222', name: 'Drama', slug: 'drama' }],
  availableBranchCount: 1,
  upcomingShowtimeCount: 0,
};

const MOVIE_DETAIL: PublicMovieDetailDto = {
  ...NOW_SHOWING_MOVIE,
  fullSynopsis: 'Full synopsis for Eclipse Horizon.',
  productionCountry: 'US',
  director: 'Elena Vance',
  trailerUrl: null,
  galleryImages: [],
  castAndCrew: [],
  branches: [
    {
      branchId: BRANCH_NYC_ID,
      branchName: NYC_BRANCH.name,
      branchCode: NYC_BRANCH.code,
      branchSlug: NYC_BRANCH.slug,
      city: NYC_BRANCH.city,
      timezone: NYC_BRANCH.timezone,
      currency: NYC_BRANCH.currency,
      availableFrom: null,
      availableUntil: null,
    },
    {
      branchId: BRANCH_DHK_ID,
      branchName: DHK_BRANCH.name,
      branchCode: DHK_BRANCH.code,
      branchSlug: DHK_BRANCH.slug,
      city: DHK_BRANCH.city,
      timezone: DHK_BRANCH.timezone,
      currency: DHK_BRANCH.currency,
      availableFrom: null,
      availableUntil: null,
    },
  ],
  showtimes: [
    {
      id: SHOWTIME_NYC_ID,
      movieId: MOVIE_ID,
      branchId: BRANCH_NYC_ID,
      branchName: NYC_BRANCH.name,
      branchSlug: NYC_BRANCH.slug,
      branchCity: NYC_BRANCH.city,
      branchTimezone: NYC_BRANCH.timezone,
      cinemaId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      cinemaName: 'Manhattan Hall 1',
      screenId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      screenName: 'Screen 1 IMAX',
      screenType: 'IMAX',
      layoutVersionId: '99999999-9999-4999-8999-999999999991',
      layoutTotalCapacity: 120,
      startTime: '2026-12-15T23:00:00.000Z',
      endTime: '2026-12-16T01:22:00.000Z',
      localDate: '2026-12-15',
      localStartTime: '18:00',
      localEndTime: '20:22',
      language: 'English',
      subtitleLanguage: null,
      basePrice: '18.00',
      pricingCurrency: 'USD',
      status: 'PUBLISHED',
      availableSeats: 94,
    },
    {
      id: SHOWTIME_DHK_ID,
      movieId: MOVIE_ID,
      branchId: BRANCH_DHK_ID,
      branchName: DHK_BRANCH.name,
      branchSlug: DHK_BRANCH.slug,
      branchCity: DHK_BRANCH.city,
      branchTimezone: DHK_BRANCH.timezone,
      cinemaId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
      cinemaName: 'Gulshan Screen Suite',
      screenId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
      screenName: 'Screen 2 Atmos',
      screenType: 'DOLBY_ATMOS',
      layoutVersionId: '99999999-9999-4999-8999-999999999992',
      layoutTotalCapacity: 80,
      startTime: '2026-12-16T14:00:00.000Z',
      endTime: '2026-12-16T16:22:00.000Z',
      localDate: '2026-12-16',
      localStartTime: '20:00',
      localEndTime: '22:22',
      language: 'English',
      subtitleLanguage: 'Bengali',
      basePrice: '850.00',
      pricingCurrency: 'BDT',
      status: 'PUBLISHED',
      availableSeats: 62,
    },
  ],
};

test.describe('Phase 8 Customer Website & Booking Journey Entry (mocked API integration)', () => {
  test('renders honest homepage empty state when zero published movies exist', async ({ page }) => {
    await page.route('**/api/v1/public/branches', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });
    await page.route(
      /\/api\/v1\/public\/movies(\/now-showing|\/coming-soon)?(\?.*)?$/,
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: { items: [], meta: { page: 1, limit: 8, totalItems: 0, totalPages: 1 } },
          }),
        });
      },
    );

    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Welcome to Scenovix Cinemas' })).toBeVisible();
    await expect(page.getByText('No Now Showing titles are currently published.')).toBeVisible();
  });

  test('completes full discovery journey: homepage -> catalogue -> movie -> branch/date -> login redirect -> seat entry', async ({
    page,
  }) => {
    let customerAuthenticated = false;
    let profileState = {
      id: '33333333-3333-4333-8333-333333333331',
      email: 'alice@example.com',
      phone: '+15550101010',
      status: 'ACTIVE',
      firstName: 'Alice',
      lastName: 'Viewer',
      displayName: 'Alice Viewer',
      preferredLanguage: 'en',
      emailVerifiedAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    };

    const customerUserPayload = () => ({
      id: profileState.id,
      email: profileState.email,
      phone: profileState.phone,
      status: profileState.status,
      firstName: profileState.firstName,
      lastName: profileState.lastName,
      displayName: profileState.displayName,
      emailVerifiedAt: profileState.emailVerifiedAt,
      roles: ['CUSTOMER'],
      permissions: ['booking.create', 'seating.view'],
      assignedBranches: [],
      sessionId: '44444444-4444-4444-8444-444444444441',
      portal: 'CUSTOMER',
    });

    await page.route('**/api/v1/public/genres', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            { id: '11111111-1111-4111-8111-111111111111', name: 'Sci-Fi', slug: 'sci-fi' },
            { id: '22222222-2222-4222-8222-222222222222', name: 'Drama', slug: 'drama' },
          ],
        }),
      });
    });

    await page.route('**/api/v1/public/branches', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [NYC_BRANCH, DHK_BRANCH] }),
      });
    });

    await page.route(/\/api\/v1\/public\/branches\/manhattan-cinema-center$/, async (route) => {
      const detail: PublicBranchDetailDto = {
        ...NYC_BRANCH,
        description: 'Flagship Midtown theatre.',
        postalCode: '10007',
        cinemas: [
          {
            id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
            name: 'Manhattan Hall 1',
            code: 'MAN-1',
            locationWithinBranch: 'Level 2',
            screens: [
              {
                id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
                name: 'Screen 1 IMAX',
                screenNumber: 1,
                screenType: 'IMAX',
              },
            ],
          },
        ],
        movies: [NOW_SHOWING_MOVIE],
        showtimes: [MOVIE_DETAIL.showtimes[0]!],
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
        const url = new URL(route.request().url());
        const pathname = url.pathname;
        const search = (url.searchParams.get('search') ?? '').toLowerCase();
        const status = url.searchParams.get('status') ?? '';
        let items = [NOW_SHOWING_MOVIE, COMING_SOON_MOVIE];
        if (pathname.endsWith('/now-showing') || status === 'NOW_SHOWING') {
          items = [NOW_SHOWING_MOVIE];
        } else if (pathname.endsWith('/coming-soon') || status === 'COMING_SOON') {
          items = [COMING_SOON_MOVIE];
        }
        if (search) {
          items = items.filter((m) => m.title.toLowerCase().includes(search));
        }
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: { items, meta: { page: 1, limit: 12, totalItems: items.length, totalPages: 1 } },
          }),
        });
      },
    );

    await page.route(/\/api\/v1\/public\/movies\/eclipse-horizon$/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: MOVIE_DETAIL }),
      });
    });

    await page.route(
      new RegExp(`/api/v1/public/showtimes/${SHOWTIME_DHK_ID}/seats$`),
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              showtime: {
                ...MOVIE_DETAIL.showtimes[1]!,
                movieTitle: NOW_SHOWING_MOVIE.title,
                movieSlug: NOW_SHOWING_MOVIE.slug,
                durationMinutes: NOW_SHOWING_MOVIE.durationMinutes,
                layoutVersionNumber: 1,
                layoutVersionName: 'Standard',
                stageWidth: 100,
                stageDepth: 100,
                screenWidth: 18,
                screenHeight: 9,
                maxSeatsPerBooking: 10,
                holdDurationSeconds: 300,
                maxHoldExtensions: 2,
                serverNow: new Date().toISOString(),
                inventoryVersion: 1,
              },
              summary: {
                totalSeats: 1,
                availableSeats: 1,
                heldSeats: 0,
                soldSeats: 0,
                blockedSeats: 0,
                unavailableSeats: 0,
              },
              categories: [
                {
                  id: 'cat-1',
                  code: 'STD',
                  name: 'Standard',
                  colorHex: '#64748b',
                  isSellable: true,
                },
              ],
              sections: [
                {
                  id: 'sec-1',
                  name: 'Center',
                  sectionCode: 'C',
                  sectionType: 'CENTER',
                  displayOrder: 0,
                  xPosition: 10,
                  yPosition: 15,
                  width: 80,
                  height: 60,
                  rows: [
                    {
                      id: 'row-1',
                      rowLabel: 'A',
                      rowOrder: 0,
                      xPosition: 20,
                      yPosition: 24,
                      elevationZ: 0.5,
                      seatSpacing: 4,
                      rowSpacing: 5,
                      alignment: 'CENTER',
                      seats: [
                        {
                          showtimeSeatId: 'inv-1',
                          seatId: '77777777-7777-4777-8777-777777777771',
                          sectionId: 'sec-1',
                          rowId: 'row-1',
                          categoryId: 'cat-1',
                          categoryName: 'Standard',
                          categoryCode: 'STD',
                          categoryColorHex: '#64748b',
                          seatLabel: 'C-A1',
                          seatNumber: 1,
                          rowLabel: 'A',
                          sectionCode: 'C',
                          sectionName: 'Center',
                          xPosition: 45,
                          yPosition: 24,
                          zPosition: 0.5,
                          rotation: 0,
                          isAccessible: false,
                          accessibilityType: null,
                          companionSeatLabel: null,
                          state: 'AVAILABLE',
                          price: '850.00',
                          currency: 'BDT',
                          holdExpiresAt: null,
                          version: 1,
                        },
                      ],
                    },
                  ],
                },
              ],
              elements: [],
            },
          }),
        });
      },
    );

    await page.route(
      new RegExp(`/api/v1/customer/showtimes/${SHOWTIME_DHK_ID}/holds/current$`),
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: null }),
        });
      },
    );

    await page.route(
      new RegExp(`/api/v1/public/showtimes/${SHOWTIME_DHK_ID}/seats$`),
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              showtime: {
                ...MOVIE_DETAIL.showtimes[1]!,
                movieTitle: NOW_SHOWING_MOVIE.title,
                movieSlug: NOW_SHOWING_MOVIE.slug,
                durationMinutes: NOW_SHOWING_MOVIE.durationMinutes,
                layoutVersionNumber: 1,
                layoutVersionName: 'Standard',
                stageWidth: 100,
                stageDepth: 100,
                screenWidth: 18,
                screenHeight: 9,
                maxSeatsPerBooking: 10,
                holdDurationSeconds: 300,
                maxHoldExtensions: 2,
                serverNow: new Date().toISOString(),
                inventoryVersion: 1,
              },
              summary: {
                totalSeats: 1,
                availableSeats: 1,
                heldSeats: 0,
                soldSeats: 0,
                blockedSeats: 0,
                unavailableSeats: 0,
              },
              categories: [
                {
                  id: 'cat-1',
                  code: 'STD',
                  name: 'Standard',
                  colorHex: '#64748b',
                  isSellable: true,
                },
              ],
              sections: [
                {
                  id: 'sec-1',
                  name: 'Center',
                  sectionCode: 'C',
                  sectionType: 'CENTER',
                  displayOrder: 0,
                  xPosition: 10,
                  yPosition: 15,
                  width: 80,
                  height: 60,
                  rows: [
                    {
                      id: 'row-1',
                      rowLabel: 'A',
                      rowOrder: 0,
                      xPosition: 20,
                      yPosition: 24,
                      elevationZ: 0.5,
                      seatSpacing: 4,
                      rowSpacing: 5,
                      alignment: 'CENTER',
                      seats: [
                        {
                          showtimeSeatId: 'inv-1',
                          seatId: '77777777-7777-4777-8777-777777777771',
                          sectionId: 'sec-1',
                          rowId: 'row-1',
                          categoryId: 'cat-1',
                          categoryName: 'Standard',
                          categoryCode: 'STD',
                          categoryColorHex: '#64748b',
                          seatLabel: 'C-A1',
                          seatNumber: 1,
                          rowLabel: 'A',
                          sectionCode: 'C',
                          sectionName: 'Center',
                          xPosition: 45,
                          yPosition: 24,
                          zPosition: 0.5,
                          rotation: 0,
                          isAccessible: false,
                          accessibilityType: null,
                          companionSeatLabel: null,
                          state: 'AVAILABLE',
                          price: '850.00',
                          currency: 'BDT',
                          holdExpiresAt: null,
                          version: 1,
                        },
                      ],
                    },
                  ],
                },
              ],
              elements: [],
            },
          }),
        });
      },
    );

    await page.route(
      new RegExp(`/api/v1/customer/showtimes/${SHOWTIME_DHK_ID}/holds/current$`),
      async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: null }),
        });
      },
    );

    await page.route(new RegExp(`/api/v1/public/showtimes/${SHOWTIME_DHK_ID}$`), async (route) => {
      const detail: PublicShowtimeDetailDto = {
        showtime: MOVIE_DETAIL.showtimes[1]!,
        movie: {
          id: NOW_SHOWING_MOVIE.id,
          title: NOW_SHOWING_MOVIE.title,
          slug: NOW_SHOWING_MOVIE.slug,
          posterUrl: null,
          backdropUrl: null,
          durationMinutes: NOW_SHOWING_MOVIE.durationMinutes,
          ageRating: NOW_SHOWING_MOVIE.ageRating,
          language: NOW_SHOWING_MOVIE.language,
          status: NOW_SHOWING_MOVIE.status,
        },
        availability: {
          inventoryInitialized: true,
          totalSeats: 80,
          availableSeats: 62,
          heldSeats: 4,
          soldSeats: 14,
          blockedSeats: 0,
          bookable: true,
        },
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: detail }),
      });
    });

    await page.route('**/api/v1/auth/customer/login', async (route) => {
      customerAuthenticated = true;
      await page
        .context()
        .addCookies([
          { name: 'scenovix_csrf_token', value: 'csrf-cust', domain: 'localhost', path: '/' },
        ]);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            accessToken: 'mock-customer-jwt',
            expiresInSeconds: 600,
            csrfToken: 'csrf-cust',
            user: customerUserPayload(),
          },
        }),
      });
    });

    await page.route('**/api/v1/auth/customer/refresh', async (route) => {
      if (!customerAuthenticated) {
        await route.fulfill({ status: 401, contentType: 'application/json', body: '{}' });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            accessToken: 'mock-customer-jwt',
            expiresInSeconds: 600,
            csrfToken: 'csrf-cust',
            user: customerUserPayload(),
          },
        }),
      });
    });

    await page.route('**/api/v1/customer/account/profile', async (route) => {
      if (route.request().method() === 'PATCH') {
        const body = route.request().postDataJSON() as typeof profileState;
        profileState = { ...profileState, ...body };
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: profileState }),
      });
    });

    // 1. Open Homepage & verify hero, Now Showing, Coming Soon, Branches
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Eclipse Horizon', level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Now Showing' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Coming Soon' })).toBeVisible();
    await expect(page.getByText('Monsoon Echoes').first()).toBeVisible();
    await expect(page.getByText('Dhaka Gulshan Plex').first()).toBeVisible();

    // 2. Navigate to /branches and explore Manhattan Cinema Center
    await page.getByRole('link', { name: 'Branches', exact: true }).click();
    await page.waitForURL('**/branches');
    await expect(page.getByRole('heading', { name: 'Scenovix Cinema Branches' })).toBeVisible();

    // 3. Navigate to /movies & filter to Eclipse Horizon, then open Movie Details
    await page.goto('/movies');
    await expect(page.getByRole('heading', { name: 'Cinema Movie Catalogue' })).toBeVisible();
    await page.getByLabel('Search movies').fill('Eclipse');
    await page.getByRole('link', { name: 'View Details' }).first().click();
    await expect(page).toHaveURL(/\/movies\/eclipse-horizon/);

    // 4. Filter by Dhaka branch & select Dec 16 date pill (verifying Asia/Dhaka timezone!)
    await page.getByLabel('Filter showtimes by branch').selectOption(BRANCH_DHK_ID);
    await expect(page.getByText('20:00 – 22:22')).toBeVisible();
    await expect(page.getByText('2026-12-16 (Asia/Dhaka)')).toBeVisible();
    await expect(page.getByText('62 seats available')).toBeVisible();

    // 5. Click Choose Seats while unauthenticated -> redirected to /login?next=/showtimes/.../seats
    await page.getByRole('link', { name: 'Choose Seats' }).click();
    await page.waitForURL(/\/login\?next=/);

    // 6. Sign in -> returns cleanly to /showtimes/[showtimeId]/seats
    await page.getByLabel('Email or phone').fill('alice@example.com');
    await page.getByLabel('Password', { exact: true }).fill('CustStrong!123');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await page.waitForURL(new RegExp(`/showtimes/${SHOWTIME_DHK_ID}/seats`));
    await expect(page.getByRole('heading', { name: 'Eclipse Horizon', level: 1 })).toBeVisible();
    await expect(page.getByText(/Asia\/Dhaka/)).toBeVisible();
    await expect(page.getByRole('button', { name: /Seat C-A1/ })).toBeVisible();

    // 7. Visit Account & Profile, verify honest empty booking state & update profile
    await page.goto('/account');
    await expect(page.getByRole('main').getByText('Alice Viewer')).toBeVisible();
    await expect(page.getByText('No bookings available yet')).toBeVisible();

    await page.goto('/account/profile');
    await page.getByLabel('Display Name').fill('Alice Cinema');
    await page.getByRole('button', { name: 'Save Profile Changes' }).click();
    await expect(page.getByText('Your profile details have been updated.')).toBeVisible();

    // Verify localStorage stays untouched (zero token leakage)
    const localStorageKeys = await page.evaluate(() => Object.keys(window.localStorage));
    expect(localStorageKeys).toEqual([]);
  });

  test('maintains zero horizontal overflow at mobile 360px, 390px, tablet 768px, and desktop 1280px', async ({
    page,
  }) => {
    await page.route('**/api/v1/public/**', async (route) => {
      const url = route.request().url();
      if (url.includes('/public/branches')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: [NYC_BRANCH] }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [NOW_SHOWING_MOVIE],
            meta: { page: 1, limit: 12, totalItems: 1, totalPages: 1 },
          },
        }),
      });
    });

    for (const width of [360, 390, 768, 1280]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await expect(page.getByRole('heading', { name: 'Eclipse Horizon', level: 1 })).toBeVisible();
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth,
      );
      expect(overflow).toBe(false);
    }
  });
});
