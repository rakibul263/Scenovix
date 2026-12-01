import { expect, type Page, test } from '@playwright/test';
import type {
  CanonicalSeatStateValue,
  SeatHoldGroupDto,
  ShowtimeInventorySeatDto,
  ShowtimeSeatMapResponseDto,
} from '@scenovix/shared';

const SHOWTIME_ID = 'ffffffff-ffff-4fff-8fff-fffffffffff9';
const BRANCH_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const CINEMA_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const SCREEN_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
const MOVIE_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
const LAYOUT_VERSION_ID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
const HOLD_ID = '99999999-9999-4999-8999-999999999991';
const CUSTOMER_ID = '33333333-3333-4333-8333-333333333333';

function makeSeat(params: {
  seatId: string;
  showtimeSeatId: string;
  seatLabel: string;
  sectionId: string;
  sectionCode: string;
  sectionName: string;
  rowId: string;
  rowLabel: string;
  seatNumber: number;
  xPosition: number;
  yPosition: number;
  zPosition: number;
  categoryId: string;
  categoryCode: string;
  categoryName: string;
  categoryColorHex: string;
  price: string;
  state: CanonicalSeatStateValue;
  isAccessible?: boolean;
  holdExpiresAt?: string | null;
  version?: number;
}): ShowtimeInventorySeatDto {
  return {
    showtimeSeatId: params.showtimeSeatId,
    seatId: params.seatId,
    sectionId: params.sectionId,
    rowId: params.rowId,
    categoryId: params.categoryId,
    categoryName: params.categoryName,
    categoryCode: params.categoryCode,
    categoryColorHex: params.categoryColorHex,
    seatLabel: params.seatLabel,
    seatNumber: params.seatNumber,
    rowLabel: params.rowLabel,
    sectionCode: params.sectionCode,
    sectionName: params.sectionName,
    xPosition: params.xPosition,
    yPosition: params.yPosition,
    zPosition: params.zPosition,
    rotation: 0,
    isAccessible: params.isAccessible ?? false,
    accessibilityType: params.isAccessible ? 'WHEELCHAIR' : null,
    companionSeatLabel: null,
    state: params.state,
    price: params.price,
    currency: 'USD',
    holdExpiresAt: params.holdExpiresAt ?? null,
    version: params.version ?? 1,
  };
}

function createArbitrarySeatMap(overrides?: {
  heldSeatIds?: string[];
  holdExpiresAt?: string | null;
}): ShowtimeSeatMapResponseDto {
  const heldSet = new Set(overrides?.heldSeatIds ?? []);
  const expires = overrides?.holdExpiresAt ?? null;
  const nowIso = new Date().toISOString();

  return {
    showtime: {
      id: SHOWTIME_ID,
      movieId: MOVIE_ID,
      movieTitle: 'Eclipse Horizon',
      movieSlug: 'eclipse-horizon',
      durationMinutes: 142,
      branchId: BRANCH_ID,
      branchName: 'Manhattan Cinema Center',
      branchTimezone: 'America/New_York',
      cinemaId: CINEMA_ID,
      cinemaName: 'Scenovix Midtown 8',
      screenId: SCREEN_ID,
      screenName: 'Screen 1 IMAX',
      screenType: 'IMAX',
      layoutVersionId: LAYOUT_VERSION_ID,
      layoutVersionNumber: 3,
      layoutVersionName: 'v3 IMAX Standard',
      stageWidth: 100,
      stageDepth: 100,
      screenWidth: 18,
      screenHeight: 10,
      orientation: 'TOP',
      screenPositionConfig: {
        centerX: 50,
        centerY: 4,
        centerZ: 2.5,
        tiltDegrees: 5,
      },
      coordinateUnit: 'NORMALIZED',
      layoutConfig: {
        coordinateSystem: 'NORMALIZED_TOP_LEFT',
        viewerEyeHeight: 1.15,
        rowTierRise: 0.35,
        screenElevationZ: 2,
      },
      maxSeatsPerBooking: 3,
      holdDurationSeconds: 600,
      maxHoldExtensions: 2,
      serverNow: nowIso,
      startTime: '2026-12-17T00:30:00.000Z',
      endTime: '2026-12-17T02:52:00.000Z',
      localDate: '2026-12-16',
      localStartTime: '19:30',
      localEndTime: '21:52',
      status: 'SCHEDULED',
      inventoryVersion: 14,
    },
    summary: {
      totalSeats: 11,
      availableSeats: 8 - heldSet.size,
      heldSeats: 1 + heldSet.size,
      soldSeats: 1,
      blockedSeats: 1,
      unavailableSeats: 0,
    },
    categories: [
      {
        id: 'cat-reg',
        code: 'REGULAR',
        name: 'Regular',
        colorHex: '#38bdf8',
        isSellable: true,
      },
      {
        id: 'cat-vip',
        code: 'VIP',
        name: 'VIP Lounge',
        colorHex: '#f59e0b',
        isSellable: true,
      },
      {
        id: 'cat-acc',
        code: 'ACCESSIBLE',
        name: 'Accessible Companion',
        colorHex: '#14b8a6',
        isSellable: true,
      },
    ],
    sections: [
      {
        id: 'sec-left',
        name: 'Left Balcony Wing',
        sectionCode: 'LEFT',
        sectionType: 'LEFT',
        displayOrder: 1,
        xPosition: 10,
        yPosition: 30,
        width: 32,
        height: 40,
        rows: [
          {
            id: 'row-la',
            rowLabel: 'A',
            rowOrder: 1,
            xPosition: 14,
            yPosition: 34,
            elevationZ: 1.0,
            seatSpacing: 8,
            rowSpacing: 14,
            alignment: 'LEFT',
            seats: [
              makeSeat({
                seatId: 'seat-l-a1',
                showtimeSeatId: 'ss-l-a1',
                seatLabel: 'L-A1',
                sectionId: 'sec-left',
                sectionCode: 'LEFT',
                sectionName: 'Left Balcony Wing',
                rowId: 'row-la',
                rowLabel: 'A',
                seatNumber: 1,
                xPosition: 14,
                yPosition: 34,
                zPosition: 1.0,
                categoryId: 'cat-reg',
                categoryCode: 'REGULAR',
                categoryName: 'Regular',
                categoryColorHex: '#38bdf8',
                price: '16.00',
                state: heldSet.has('seat-l-a1') ? 'HELD' : 'AVAILABLE',
                holdExpiresAt: heldSet.has('seat-l-a1') ? expires : null,
              }),
              makeSeat({
                seatId: 'seat-l-a2',
                showtimeSeatId: 'ss-l-a2',
                seatLabel: 'L-A2',
                sectionId: 'sec-left',
                sectionCode: 'LEFT',
                sectionName: 'Left Balcony Wing',
                rowId: 'row-la',
                rowLabel: 'A',
                seatNumber: 2,
                xPosition: 22,
                yPosition: 34,
                zPosition: 1.0,
                categoryId: 'cat-reg',
                categoryCode: 'REGULAR',
                categoryName: 'Regular',
                categoryColorHex: '#38bdf8',
                price: '16.00',
                state: 'SOLD',
                version: 2,
              }),
            ],
          },
          {
            id: 'row-lb',
            rowLabel: 'B',
            rowOrder: 2,
            xPosition: 14,
            yPosition: 52,
            elevationZ: 1.5,
            seatSpacing: 8,
            rowSpacing: 14,
            alignment: 'LEFT',
            seats: [
              makeSeat({
                seatId: 'seat-l-b1',
                showtimeSeatId: 'ss-l-b1',
                seatLabel: 'L-B1',
                sectionId: 'sec-left',
                sectionCode: 'LEFT',
                sectionName: 'Left Balcony Wing',
                rowId: 'row-lb',
                rowLabel: 'B',
                seatNumber: 1,
                xPosition: 14,
                yPosition: 52,
                zPosition: 1.5,
                categoryId: 'cat-reg',
                categoryCode: 'REGULAR',
                categoryName: 'Regular',
                categoryColorHex: '#38bdf8',
                price: '16.00',
                state: 'BLOCKED',
              }),
              makeSeat({
                seatId: 'seat-l-b2',
                showtimeSeatId: 'ss-l-b2',
                seatLabel: 'L-B2',
                sectionId: 'sec-left',
                sectionCode: 'LEFT',
                sectionName: 'Left Balcony Wing',
                rowId: 'row-lb',
                rowLabel: 'B',
                seatNumber: 2,
                xPosition: 22,
                yPosition: 52,
                zPosition: 1.5,
                categoryId: 'cat-acc',
                categoryCode: 'ACCESSIBLE',
                categoryName: 'Accessible Companion',
                categoryColorHex: '#14b8a6',
                price: '16.00',
                state: heldSet.has('seat-l-b2') ? 'HELD' : 'AVAILABLE',
                isAccessible: true,
                holdExpiresAt: heldSet.has('seat-l-b2') ? expires : null,
              }),
              makeSeat({
                seatId: 'seat-l-b3',
                showtimeSeatId: 'ss-l-b3',
                seatLabel: 'L-B3',
                sectionId: 'sec-left',
                sectionCode: 'LEFT',
                sectionName: 'Left Balcony Wing',
                rowId: 'row-lb',
                rowLabel: 'B',
                seatNumber: 3,
                xPosition: 30,
                yPosition: 52,
                zPosition: 1.5,
                categoryId: 'cat-reg',
                categoryCode: 'REGULAR',
                categoryName: 'Regular',
                categoryColorHex: '#38bdf8',
                price: '16.00',
                state: 'HELD',
                holdExpiresAt: new Date(Date.now() + 300_000).toISOString(),
                version: 2,
              }),
              makeSeat({
                seatId: 'seat-l-b4',
                showtimeSeatId: 'ss-l-b4',
                seatLabel: 'L-B4',
                sectionId: 'sec-left',
                sectionCode: 'LEFT',
                sectionName: 'Left Balcony Wing',
                rowId: 'row-lb',
                rowLabel: 'B',
                seatNumber: 4,
                xPosition: 38,
                yPosition: 52,
                zPosition: 1.5,
                categoryId: 'cat-reg',
                categoryCode: 'REGULAR',
                categoryName: 'Regular',
                categoryColorHex: '#38bdf8',
                price: '16.00',
                state: heldSet.has('seat-l-b4') ? 'HELD' : 'AVAILABLE',
                holdExpiresAt: heldSet.has('seat-l-b4') ? expires : null,
              }),
            ],
          },
        ],
      },
      {
        id: 'sec-center',
        name: 'Orchestra Center & Right',
        sectionCode: 'CENTER',
        sectionType: 'CENTER',
        displayOrder: 2,
        xPosition: 46,
        yPosition: 40,
        width: 48,
        height: 30,
        rows: [
          {
            id: 'row-cc',
            rowLabel: 'C',
            rowOrder: 1,
            xPosition: 48,
            yPosition: 56,
            elevationZ: 1.8,
            seatSpacing: 8,
            rowSpacing: 14,
            alignment: 'CENTER',
            seats: [
              makeSeat({
                seatId: 'seat-c-c1',
                showtimeSeatId: 'ss-c-c1',
                seatLabel: 'C-C1',
                sectionId: 'sec-center',
                sectionCode: 'CENTER',
                sectionName: 'Orchestra Center & Right',
                rowId: 'row-cc',
                rowLabel: 'C',
                seatNumber: 1,
                xPosition: 48,
                yPosition: 56,
                zPosition: 1.8,
                categoryId: 'cat-vip',
                categoryCode: 'VIP',
                categoryName: 'VIP Lounge',
                categoryColorHex: '#f59e0b',
                price: '22.00',
                state: heldSet.has('seat-c-c1') ? 'HELD' : 'AVAILABLE',
                holdExpiresAt: heldSet.has('seat-c-c1') ? expires : null,
              }),
              makeSeat({
                seatId: 'seat-c-c2',
                showtimeSeatId: 'ss-c-c2',
                seatLabel: 'C-C2',
                sectionId: 'sec-center',
                sectionCode: 'CENTER',
                sectionName: 'Orchestra Center & Right',
                rowId: 'row-cc',
                rowLabel: 'C',
                seatNumber: 2,
                xPosition: 56,
                yPosition: 56,
                zPosition: 1.8,
                categoryId: 'cat-vip',
                categoryCode: 'VIP',
                categoryName: 'VIP Lounge',
                categoryColorHex: '#f59e0b',
                price: '22.00',
                state: heldSet.has('seat-c-c2') ? 'HELD' : 'AVAILABLE',
                holdExpiresAt: heldSet.has('seat-c-c2') ? expires : null,
              }),
              makeSeat({
                seatId: 'seat-c-c3',
                showtimeSeatId: 'ss-c-c3',
                seatLabel: 'C-C3',
                sectionId: 'sec-center',
                sectionCode: 'CENTER',
                sectionName: 'Orchestra Center & Right',
                rowId: 'row-cc',
                rowLabel: 'C',
                seatNumber: 3,
                xPosition: 64,
                yPosition: 56,
                zPosition: 1.8,
                categoryId: 'cat-reg',
                categoryCode: 'REGULAR',
                categoryName: 'Regular',
                categoryColorHex: '#38bdf8',
                price: '16.00',
                state: heldSet.has('seat-c-c3') ? 'HELD' : 'AVAILABLE',
                holdExpiresAt: heldSet.has('seat-c-c3') ? expires : null,
              }),
              makeSeat({
                seatId: 'seat-c-c4',
                showtimeSeatId: 'ss-c-c4',
                seatLabel: 'C-C4',
                sectionId: 'sec-center',
                sectionCode: 'CENTER',
                sectionName: 'Orchestra Center & Right',
                rowId: 'row-cc',
                rowLabel: 'C',
                seatNumber: 4,
                xPosition: 78,
                yPosition: 44,
                zPosition: 1.2,
                categoryId: 'cat-reg',
                categoryCode: 'REGULAR',
                categoryName: 'Regular',
                categoryColorHex: '#38bdf8',
                price: '16.00',
                state: heldSet.has('seat-c-c4') ? 'HELD' : 'AVAILABLE',
                holdExpiresAt: heldSet.has('seat-c-c4') ? expires : null,
              }),
              makeSeat({
                seatId: 'seat-c-c5',
                showtimeSeatId: 'ss-c-c5',
                seatLabel: 'C-C5',
                sectionId: 'sec-center',
                sectionCode: 'CENTER',
                sectionName: 'Orchestra Center & Right',
                rowId: 'row-cc',
                rowLabel: 'C',
                seatNumber: 5,
                xPosition: 88,
                yPosition: 44,
                zPosition: 1.2,
                categoryId: 'cat-reg',
                categoryCode: 'REGULAR',
                categoryName: 'Regular',
                categoryColorHex: '#38bdf8',
                price: '16.00',
                state: heldSet.has('seat-c-c5') ? 'HELD' : 'AVAILABLE',
                holdExpiresAt: heldSet.has('seat-c-c5') ? expires : null,
              }),
            ],
          },
        ],
      },
    ],
    elements: [
      {
        id: 'el-aisle-1',
        elementType: 'AISLE',
        label: 'Aisle',
        orientation: 'VERTICAL',
        xPosition: 43,
        yPosition: 44,
        width: 4,
        height: 36,
        rotation: 0,
      },
      {
        id: 'el-walkway-1',
        elementType: 'WALKWAY',
        label: 'Cross Walkway',
        orientation: 'HORIZONTAL',
        xPosition: 50,
        yPosition: 78,
        width: 72,
        height: 4,
        rotation: 0,
      },
    ],
  };
}

async function setupAuthenticatedCustomer(page: Page) {
  await page.context().addCookies([
    {
      name: 'scenovix_csrf_token',
      value: 'csrf-seat-e2e',
      domain: 'localhost',
      path: '/',
    },
  ]);

  await page.route('**/api/v1/auth/customer/refresh', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          accessToken: 'jwt-seat-map-token',
          expiresInSeconds: 600,
          csrfToken: 'csrf-seat-e2e',
          user: {
            id: CUSTOMER_ID,
            userType: 'CUSTOMER',
            email: 'alice@example.com',
            displayName: 'Alice Viewer',
            phone: null,
            status: 'ACTIVE',
            emailVerified: true,
            roles: ['CUSTOMER'],
            permissions: ['booking.create', 'seating.view'],
            branchAccess: [],
          },
        },
      }),
    });
  });

  await page.route('**/api/v1/public/branches', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [] }),
    });
  });
}

test.describe('Phase 9: Interactive Seat Map, Seat Hold Workflow & Viewing Perspective', () => {
  test('renders uneven multi-section layout, enforces selection limits, updates viewing POV, and completes hold recovery/extend/release flow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await setupAuthenticatedCustomer(page);

    let activeHold: SeatHoldGroupDto | null = null;
    let createIdempotencyKey: string | null = null;

    await page.route('**/api/v1/public/showtimes/*/seats', async (route) => {
      const heldIds = activeHold ? activeHold.seats.map((s) => s.seatId) : [];
      const payload = createArbitrarySeatMap({
        heldSeatIds: heldIds,
        holdExpiresAt: activeHold?.expiresAt ?? null,
      });
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: payload }),
      });
    });

    await page.route('**/api/v1/customer/showtimes/*/holds/current', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: activeHold }),
      });
    });

    await page.route('**/api/v1/customer/showtimes/*/holds', async (route) => {
      const req = route.request();
      if (req.method() !== 'POST') {
        await route.fallback();
        return;
      }
      createIdempotencyKey = (await req.headerValue('idempotency-key')) ?? null;
      const body = req.postDataJSON() as { seatIds: string[] };
      const now = Date.now();
      const createdAt = new Date(now).toISOString();
      const expiresAt = new Date(now + 600_000).toISOString();
      const maxExpiresAt = new Date(now + 1_200_000).toISOString();

      activeHold = {
        holdGroupId: HOLD_ID,
        showtimeId: SHOWTIME_ID,
        branchId: BRANCH_ID,
        channel: 'ONLINE',
        status: 'ACTIVE',
        expiresAt,
        maxExpiresAt,
        extensionCount: 0,
        currency: 'USD',
        totalAmount: '38.00',
        seats: body.seatIds.map((seatId) =>
          seatId === 'seat-c-c1'
            ? {
                id: 'h-1',
                holdGroupId: HOLD_ID,
                showtimeId: SHOWTIME_ID,
                seatId,
                showtimeSeatId: 'ss-c-c1',
                seatLabel: 'C-C1',
                categoryName: 'VIP Lounge',
                price: '22.00',
                currency: 'USD',
                channel: 'ONLINE',
                status: 'ACTIVE',
                extensionCount: 0,
                expiresAt,
                maxExpiresAt,
                releasedAt: null,
                consumedAt: null,
                createdAt,
              }
            : {
                id: 'h-2',
                holdGroupId: HOLD_ID,
                showtimeId: SHOWTIME_ID,
                seatId,
                showtimeSeatId: 'ss-c-c5',
                seatLabel: 'C-C5',
                categoryName: 'Regular',
                price: '16.00',
                currency: 'USD',
                channel: 'ONLINE',
                status: 'ACTIVE',
                extensionCount: 0,
                expiresAt,
                maxExpiresAt,
                releasedAt: null,
                consumedAt: null,
                createdAt,
              },
        ),
        inventoryVersion: 15,
      };

      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: activeHold }),
      });
    });

    await page.route(`**/api/v1/customer/holds/${HOLD_ID}/extend`, async (route) => {
      if (!activeHold) {
        await route.fulfill({
          status: 404,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, message: 'Hold not found' }),
        });
        return;
      }
      const nextExpires = new Date(Date.now() + 840_000).toISOString();
      activeHold = {
        ...activeHold,
        expiresAt: nextExpires,
        extensionCount: 1,
        seats: activeHold.seats.map((seat) => ({
          ...seat,
          extensionCount: 1,
          expiresAt: nextExpires,
        })),
        inventoryVersion: 16,
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: activeHold }),
      });
    });

    await page.route(`**/api/v1/customer/holds/${HOLD_ID}`, async (route) => {
      if (route.request().method() === 'DELETE') {
        activeHold = null;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              releasedHoldIds: ['h-1', 'h-2'],
              showtimeId: SHOWTIME_ID,
              inventoryVersion: 17,
            },
          }),
        });
        return;
      }
      await route.fallback();
    });

    await page.goto(`/showtimes/${SHOWTIME_ID}/seats`);

    // 1. Verify uneven multi-section layout, non-seat elements, and legend
    await expect(page.getByRole('heading', { name: 'Eclipse Horizon', level: 1 })).toBeVisible();
    await expect(page.getByText('Left Balcony Wing').first()).toBeVisible();
    await expect(page.getByText('Orchestra Center & Right').first()).toBeVisible();
    await expect(page.getByText('Accessible Companion').first()).toBeVisible();
    await expect(page.getByText('Aisle', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Cross Walkway', { exact: true }).first()).toBeVisible();

    // 2. Verify SOLD / BLOCKED / HELD-by-other seats cannot be selected
    const soldSeat = page.getByRole('button', { name: /Seat L-A2/ });
    const blockedSeat = page.getByRole('button', { name: /Seat L-B1/ });
    const heldOtherSeat = page.getByRole('button', { name: /Seat L-B3/ });
    await expect(soldSeat).toHaveAttribute('aria-disabled', 'true');
    await expect(blockedSeat).toHaveAttribute('aria-disabled', 'true');
    await expect(heldOtherSeat).toHaveAttribute('aria-disabled', 'true');

    await soldSeat.click({ force: true });
    await blockedSeat.click({ force: true });
    await heldOtherSeat.click({ force: true });
    await expect(page.getByText('Select Seats to Continue')).toBeVisible();

    // 3. Select center seat & verify centered viewing perspective + honest disclaimer
    await page.getByRole('button', { name: /Seat C-C1/ }).click();
    await expect(page.getByText('Seat Viewing Perspective')).toBeVisible();
    await expect(page.getByText('Centered view')).toBeVisible();
    await expect(
      page.getByText(
        'Viewing preview is an approximate visualization based on cinema layout geometry. Actual viewing experience may vary.',
      ),
    ).toBeVisible();

    // 4. Select right-wing seat & verify viewing angle switches to right side-angle
    await page.getByRole('button', { name: /Seat C-C5/ }).click();
    await expect(page.getByText('Side-angle view (right)')).toBeVisible();

    // 5. Enforce maxSeatsPerBooking (3 max)
    await page.getByRole('button', { name: /Seat L-B2/ }).click();
    await page.getByRole('button', { name: /Seat L-A1/ }).click();
    await expect(page.getByText('You can select up to 3 seats per booking.')).toBeVisible();

    // Deselect L-B2 so we hold C-C1 (VIP $22) + C-C5 (Regular $16) = $38.00
    await page.getByRole('button', { name: /Seat L-B2/ }).click();
    await expect(page.getByText('USD 38.00').first()).toBeVisible();

    // 6. Submit temporary seat hold & verify Idempotency-Key + active hold state + zero localStorage
    await page.getByRole('button', { name: 'Hold 2 Seats Temporarily' }).click();
    await expect(page.getByText('Temporary Seat Hold')).toBeVisible();
    await expect(page.getByText('Continue to Booking Summary')).toBeVisible();
    expect(createIdempotencyKey).toBeTruthy();

    const localStorageKeys = await page.evaluate(() => Object.keys(window.localStorage));
    expect(localStorageKeys).toEqual([]);

    // 7. Reload page -> recover active hold from backend GET /holds/current
    await page.reload();
    await expect(page.getByText('Temporary Seat Hold')).toBeVisible();
    await expect(page.getByText('Extend Hold (0/2 used)')).toBeVisible();

    // 8. Extend hold
    await page.getByRole('button', { name: 'Extend Hold (0/2 used)' }).click();
    await expect(page.getByText('Extend Hold (1/2 used)')).toBeVisible();

    // 9. Release hold via confirmation & restore seats to selectable state
    await page.getByRole('button', { name: 'Release Hold & Change Seats' }).click();
    await page.getByRole('button', { name: 'Confirm Release' }).click();
    await expect(page.getByText('Select Seats to Continue')).toBeVisible();
    await expect(page.getByRole('button', { name: /Seat C-C1/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  test('handles unavailable showtime error gracefully without crashing', async ({ page }) => {
    await setupAuthenticatedCustomer(page);

    await page.route('**/api/v1/public/showtimes/*/seats', async (route) => {
      await route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({
          success: false,
          error: 'SHOWTIME_UNAVAILABLE',
          message: 'Showtime could not be found or is no longer open for booking.',
        }),
      });
    });

    await page.route('**/api/v1/customer/showtimes/*/holds/current', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: null }),
      });
    });

    await page.goto(`/showtimes/${SHOWTIME_ID}/seats`);
    await expect(page.getByRole('heading', { name: 'Showtime Not Available' })).toBeVisible();
    await expect(
      page.getByText(
        'This showtime does not exist, has already started, was cancelled, or is no longer published.',
      ),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Back to Movie Catalogue' })).toBeVisible();
  });

  test('supports responsive mobile 390px viewport with sticky summary bar, drawer, and zero horizontal overflow', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setupAuthenticatedCustomer(page);

    await page.route('**/api/v1/public/showtimes/*/seats', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: createArbitrarySeatMap() }),
      });
    });

    await page.route('**/api/v1/customer/showtimes/*/holds/current', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: null }),
      });
    });

    await page.goto(`/showtimes/${SHOWTIME_ID}/seats`);
    await expect(page.getByRole('heading', { name: 'Eclipse Horizon', level: 1 })).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasHorizontalOverflow).toBe(false);

    // Select a seat on the map, then open mobile sticky drawer to review summary & POV
    await page.getByRole('button', { name: /Seat C-C1/ }).click();
    await page.getByRole('button', { name: /Review & Hold/ }).click();
    await expect(
      page.getByRole('heading', { name: 'Seat Summary & Viewing Preview' }),
    ).toBeVisible();
    await expect(page.getByRole('dialog').getByText('Seat Viewing Perspective')).toBeVisible();
  });
});
