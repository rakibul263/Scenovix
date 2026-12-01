import { expect, type Page, test } from '@playwright/test';
import type {
  BookingDetailDto,
  BookingStatusValue,
  BookingSummaryDto,
  PaymentStatusValue,
  SeatHoldGroupDto,
  ShowtimeSeatMapResponseDto,
} from '@scenovix/shared';

const SHOWTIME_ID = 'ffffffff-ffff-4fff-8fff-fffffffffff1';
const BRANCH_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const CINEMA_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
const SCREEN_ID = 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1';
const MOVIE_ID = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
const LAYOUT_VERSION_ID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';
const HOLD_ID = '99999999-9999-4999-8999-999999999910';
const BOOKING_ID = '77777777-7777-4777-8777-777777777710';
const PAYMENT_ID_1 = '66666666-6666-4666-8666-666666666611';
const PAYMENT_ID_2 = '66666666-6666-4666-8666-666666666612';
const CUSTOMER_ID = '33333333-3333-4333-8333-333333333333';
const BOOKING_REF = 'SCX-29KP4T-8MQZ';

function buildSeatMap(held: boolean): ShowtimeSeatMapResponseDto {
  const nowIso = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 600_000).toISOString();

  return {
    showtime: {
      id: SHOWTIME_ID,
      movieId: MOVIE_ID,
      movieTitle: 'Eclipse Horizon',
      movieSlug: 'eclipse-horizon',
      durationMinutes: 142,
      branchId: BRANCH_ID,
      branchName: 'Dhaka Gulshan Plex',
      branchTimezone: 'Asia/Dhaka',
      cinemaId: CINEMA_ID,
      cinemaName: 'Scenovix Gulshan 5',
      screenId: SCREEN_ID,
      screenName: 'Screen 1 IMAX',
      screenType: 'IMAX',
      layoutVersionId: LAYOUT_VERSION_ID,
      layoutVersionNumber: 2,
      layoutVersionName: 'v2 Standard',
      stageWidth: 100,
      stageDepth: 100,
      screenWidth: 18,
      screenHeight: 10,
      orientation: 'TOP',
      coordinateUnit: 'NORMALIZED',
      maxSeatsPerBooking: 4,
      holdDurationSeconds: 600,
      maxHoldExtensions: 2,
      serverNow: nowIso,
      startTime: '2026-12-17T14:00:00.000Z',
      endTime: '2026-12-17T16:22:00.000Z',
      localDate: '2026-12-17',
      localStartTime: '20:00',
      localEndTime: '22:22',
      status: 'PUBLISHED',
      inventoryVersion: 5,
    },
    summary: {
      totalSeats: 2,
      availableSeats: held ? 1 : 2,
      heldSeats: held ? 1 : 0,
      soldSeats: 0,
      blockedSeats: 0,
      unavailableSeats: 0,
    },
    categories: [
      {
        id: 'cat-vip',
        code: 'VIP',
        name: 'VIP Lounge',
        colorHex: '#f59e0b',
        isSellable: true,
      },
    ],
    sections: [
      {
        id: 'sec-center',
        name: 'Center',
        sectionCode: 'C',
        sectionType: 'CENTER',
        displayOrder: 1,
        xPosition: 20,
        yPosition: 20,
        width: 60,
        height: 50,
        rows: [
          {
            id: 'row-a',
            rowLabel: 'A',
            rowOrder: 1,
            xPosition: 30,
            yPosition: 45,
            elevationZ: 1.0,
            seatSpacing: 12,
            rowSpacing: 14,
            alignment: 'CENTER',
            seats: [
              {
                showtimeSeatId: 'ss-ca1',
                seatId: 'seat-ca1',
                sectionId: 'sec-center',
                rowId: 'row-a',
                categoryId: 'cat-vip',
                categoryName: 'VIP Lounge',
                categoryCode: 'VIP',
                categoryColorHex: '#f59e0b',
                seatLabel: 'C-A1',
                seatNumber: 1,
                rowLabel: 'A',
                sectionCode: 'C',
                sectionName: 'Center',
                xPosition: 45,
                yPosition: 48,
                zPosition: 1.0,
                rotation: 0,
                isAccessible: false,
                accessibilityType: null,
                companionSeatLabel: null,
                state: held ? 'HELD' : 'AVAILABLE',
                price: '500.00',
                currency: 'BDT',
                holdExpiresAt: held ? expiresAt : null,
                version: 1,
              },
              {
                showtimeSeatId: 'ss-ca2',
                seatId: 'seat-ca2',
                sectionId: 'sec-center',
                rowId: 'row-a',
                categoryId: 'cat-vip',
                categoryName: 'VIP Lounge',
                categoryCode: 'VIP',
                categoryColorHex: '#f59e0b',
                seatLabel: 'C-A2',
                seatNumber: 2,
                rowLabel: 'A',
                sectionCode: 'C',
                sectionName: 'Center',
                xPosition: 55,
                yPosition: 48,
                zPosition: 1.0,
                rotation: 0,
                isAccessible: false,
                accessibilityType: null,
                companionSeatLabel: null,
                state: 'AVAILABLE',
                price: '500.00',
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
  };
}

async function setupCustomerSession(page: Page) {
  await page.context().addCookies([
    {
      name: 'scenovix_csrf_token',
      value: 'csrf-p10-e2e',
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
          accessToken: 'jwt-p10-customer-token',
          expiresInSeconds: 600,
          csrfToken: 'csrf-p10-e2e',
          user: {
            id: CUSTOMER_ID,
            userType: 'CUSTOMER',
            email: 'alice@example.com',
            displayName: 'Alice Viewer',
            phone: null,
            status: 'ACTIVE',
            emailVerified: true,
            roles: ['CUSTOMER'],
            permissions: ['booking.create', 'booking.view', 'booking.cancel', 'seating.view'],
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

test.describe('Phase 10 Checkout, Payment Verification & Account Bookings History', () => {
  test('completes hold -> promo quote -> booking -> failed decline retry -> verified sandbox payment -> confirmation -> account history', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await setupCustomerSession(page);

    let activeHold: SeatHoldGroupDto | null = null;
    let bookingStatus: BookingStatusValue = 'PENDING';
    let paymentStatus: PaymentStatusValue = 'PENDING';
    let paymentCount = 0;
    const simulatedOutcomeByRef: Record<string, 'SUCCESS' | 'FAILED'> = {};
    let bookingCreated = false;
    let createBookingIdempotencyKey: string | null = null;
    let createPaymentIdempotencyKey: string | null = null;

    const makeBookingDetail = (): BookingDetailDto => {
      const nowIso = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 900_000).toISOString();
      const paymentAttempts: BookingDetailDto['payments'] = [];
      if (paymentCount >= 1) {
        paymentAttempts.push({
          id: PAYMENT_ID_1,
          provider: 'sandbox_test',
          paymentMethod: 'BKASH',
          status: paymentCount === 1 ? paymentStatus : 'FAILED',
          amount: '495.00',
          currency: 'BDT',
          providerReference: 'SCXTX-ATTEMPT-1',
          gatewayUrl: '/payment/sandbox-gateway?...',
          failureReason:
            paymentStatus === 'FAILED' ? 'Simulated gateway decline in sandbox test mode.' : null,
          expiresAt,
          paidAt: null,
          verifiedAt: nowIso,
          createdAt: nowIso,
        });
      }
      if (paymentCount >= 2) {
        paymentAttempts.push({
          id: PAYMENT_ID_2,
          provider: 'sandbox_test',
          paymentMethod: 'CARD',
          status: paymentStatus,
          amount: '495.00',
          currency: 'BDT',
          providerReference: 'SCXTX-ATTEMPT-2',
          gatewayUrl: '/payment/sandbox-gateway?...',
          failureReason: null,
          expiresAt,
          paidAt: bookingStatus === 'CONFIRMED' ? nowIso : null,
          verifiedAt: nowIso,
          createdAt: nowIso,
        });
      }

      return {
        id: BOOKING_ID,
        bookingReference: BOOKING_REF,
        holdGroupId: HOLD_ID,
        layoutVersionId: LAYOUT_VERSION_ID,
        status: bookingStatus,
        paymentStatus,
        channel: 'ONLINE',
        movieTitle: 'Eclipse Horizon',
        posterUrl: null,
        branchId: BRANCH_ID,
        branchName: 'Dhaka Gulshan Plex',
        branchTimezone: 'Asia/Dhaka',
        cinemaName: 'Scenovix Gulshan 5',
        screenName: 'Screen 1 IMAX',
        showtimeId: SHOWTIME_ID,
        showtimeStart: '2026-12-17T14:00:00.000Z',
        showtimeEnd: '2026-12-17T16:22:00.000Z',
        seatCount: 1,
        seatLabels: ['C-A1'],
        customerNameSnapshot: 'Alice Viewer',
        customerEmailSnapshot: 'alice@example.com',
        customerPhoneSnapshot: null,
        subtotal: '500.00',
        discountAmount: '50.00',
        serviceFeeAmount: '20.00',
        taxAmount: '25.00',
        totalAmount: '495.00',
        currency: 'BDT',
        requiresManualReview: false,
        reconciliationNote: null,
        expiresAt,
        confirmedAt: bookingStatus === 'CONFIRMED' ? nowIso : null,
        cancelledAt: null,
        createdAt: nowIso,
        serverNow: nowIso,
        priceBreakdown: {
          seatCount: 1,
          seatSubtotal: '500.00',
          categoryAdjustmentSummary: '1 seat(s) calculated from authoritative showtime inventory',
          discountAmount: '50.00',
          appliedDiscount: {
            discountId: 'disc-1',
            code: 'DHAKA10',
            name: '10% Dhaka Promo',
            discountType: 'PERCENTAGE',
            discountValue: '10.00',
            discountAmount: '50.00',
          },
          serviceFeeAmount: '20.00',
          taxRatePercent: '5.32',
          taxAmount: '25.00',
          totalAmount: '495.00',
          currency: 'BDT',
          pricingRuleNotes: [],
        },
        cancellationPolicy: {
          allowCustomerCancellation: false,
          cancellationCutoffMinutes: 0,
          automaticRefundSupported: true,
          policySummary:
            'Unpaid pending bookings may be cancelled before payment. Confirmed tickets are final unless eligible under cinema support review.',
        },
        checkoutOptions: {
          configured: true,
          activeProvider: 'sandbox_test',
          providerLabel: 'Sandbox Test Gateway (Non-Production Simulation)',
          isSandboxMode: true,
          notice: 'Sandbox test mode active: no real money will be charged.',
          supportedMethods: [
            {
              provider: 'sandbox_test',
              method: 'BKASH',
              label: 'bKash (Sandbox Test)',
              description: 'Simulated mobile wallet flow for non-production verification.',
              isSandbox: true,
            },
            {
              provider: 'sandbox_test',
              method: 'CARD',
              label: 'Card Payment (Sandbox Test)',
              description: 'Simulated Visa/Mastercard authorization without charging real cards.',
              isSandbox: true,
            },
          ],
        },
        seats: [
          {
            id: 'bs-1',
            seatId: 'seat-ca1',
            showtimeSeatId: 'ss-ca1',
            seatLabel: 'C-A1',
            rowLabel: 'A',
            sectionName: 'Center',
            categoryName: 'VIP Lounge',
            unitPrice: '500.00',
            ticketPrice: '500.00',
            currency: 'BDT',
          },
        ],
        payments: paymentAttempts,
        refunds: [],
        statusHistory: [
          {
            id: 'hist-1',
            fromStatus: null,
            toStatus: 'PENDING',
            actorType: 'CUSTOMER',
            changedByUserId: CUSTOMER_ID,
            reason: 'Booking created from temporary seat hold awaiting payment.',
            correlationId: null,
            createdAt: nowIso,
          },
          ...(bookingStatus === 'CONFIRMED'
            ? [
                {
                  id: 'hist-2',
                  fromStatus: 'PENDING' as const,
                  toStatus: 'CONFIRMED' as const,
                  actorType: 'CUSTOMER',
                  changedByUserId: CUSTOMER_ID,
                  reason: 'Payment independently verified with provider; booking confirmed.',
                  correlationId: 'sbx-val-2',
                  createdAt: nowIso,
                },
              ]
            : []),
        ],
      };
    };

    await page.route('**/api/v1/public/showtimes/*/seats', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: buildSeatMap(Boolean(activeHold)) }),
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
      if (route.request().method() !== 'POST') {
        await route.fallback();
        return;
      }
      const now = Date.now();
      const expiresAt = new Date(now + 600_000).toISOString();
      activeHold = {
        holdGroupId: HOLD_ID,
        showtimeId: SHOWTIME_ID,
        branchId: BRANCH_ID,
        channel: 'ONLINE',
        status: 'ACTIVE',
        expiresAt,
        maxExpiresAt: expiresAt,
        extensionCount: 0,
        currency: 'BDT',
        totalAmount: '500.00',
        inventoryVersion: 6,
        seats: [
          {
            id: 'h-ca1',
            holdGroupId: HOLD_ID,
            showtimeId: SHOWTIME_ID,
            seatId: 'seat-ca1',
            showtimeSeatId: 'ss-ca1',
            seatLabel: 'C-A1',
            categoryName: 'VIP Lounge',
            price: '500.00',
            currency: 'BDT',
            channel: 'ONLINE',
            status: 'ACTIVE',
            extensionCount: 0,
            expiresAt,
            maxExpiresAt: expiresAt,
            releasedAt: null,
            consumedAt: null,
            createdAt: new Date(now).toISOString(),
          },
        ],
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: activeHold }),
      });
    });

    await page.route('**/api/v1/customer/bookings/quote', async (route) => {
      const detail = makeBookingDetail();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            holdGroupId: HOLD_ID,
            showtimeId: SHOWTIME_ID,
            expiresAt: detail.expiresAt,
            breakdown: detail.priceBreakdown,
            cancellationPolicy: detail.cancellationPolicy,
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/customer\/bookings(\?|$)/, async (route) => {
      const req = route.request();
      if (req.method() === 'POST') {
        createBookingIdempotencyKey = (await req.headerValue('idempotency-key')) ?? null;
        bookingCreated = true;
        activeHold = null;
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: makeBookingDetail() }),
        });
        return;
      }

      const summaryList: BookingSummaryDto[] = bookingCreated
        ? [
            {
              id: BOOKING_ID,
              bookingReference: BOOKING_REF,
              status: bookingStatus,
              paymentStatus,
              channel: 'ONLINE',
              movieTitle: 'Eclipse Horizon',
              posterUrl: null,
              branchId: BRANCH_ID,
              branchName: 'Dhaka Gulshan Plex',
              branchTimezone: 'Asia/Dhaka',
              cinemaName: 'Scenovix Gulshan 5',
              screenName: 'Screen 1 IMAX',
              showtimeId: SHOWTIME_ID,
              showtimeStart: '2026-12-17T14:00:00.000Z',
              showtimeEnd: '2026-12-17T16:22:00.000Z',
              seatCount: 1,
              seatLabels: ['C-A1'],
              totalAmount: '495.00',
              currency: 'BDT',
              requiresManualReview: false,
              expiresAt: new Date(Date.now() + 900_000).toISOString(),
              confirmedAt: bookingStatus === 'CONFIRMED' ? new Date().toISOString() : null,
              cancelledAt: null,
              createdAt: new Date().toISOString(),
            },
          ]
        : [];

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: summaryList,
            meta: {
              page: 1,
              limit: 10,
              totalItems: summaryList.length,
              totalPages: 1,
            },
          },
        }),
      });
    });

    await page.route(`**/api/v1/customer/bookings/${BOOKING_ID}`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: makeBookingDetail() }),
      });
    });

    await page.route(`**/api/v1/customer/bookings/${BOOKING_ID}/payment`, async (route) => {
      const req = route.request();
      createPaymentIdempotencyKey = (await req.headerValue('idempotency-key')) ?? null;
      const body = req.postDataJSON() as { paymentMethod: string };
      paymentCount += 1;
      paymentStatus = 'PROCESSING';
      const ref = `SCXTX-ATTEMPT-${paymentCount}`;
      const payId = paymentCount === 1 ? PAYMENT_ID_1 : PAYMENT_ID_2;

      const redirectUrl = `http://localhost:3000/payment/sandbox-gateway?bookingId=${BOOKING_ID}&bookingReference=${BOOKING_REF}&paymentId=${payId}&providerReference=${ref}&amount=495.00&currency=BDT&method=${body.paymentMethod}`;

      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            bookingId: BOOKING_ID,
            bookingReference: BOOKING_REF,
            paymentId: payId,
            provider: 'sandbox_test',
            paymentMethod: body.paymentMethod,
            status: 'PROCESSING',
            amount: '495.00',
            currency: 'BDT',
            providerReference: ref,
            redirectUrl,
            isSandbox: true,
            expiresAt: new Date(Date.now() + 900_000).toISOString(),
          },
        }),
      });
    });

    await page.route('**/api/v1/payments/sandbox/*/complete', async (route) => {
      const urlParts = route.request().url().split('/');
      const ref = urlParts[urlParts.length - 2]!;
      const body = route.request().postDataJSON() as { outcome: 'SUCCESS' | 'FAILED' };
      simulatedOutcomeByRef[ref] = body.outcome;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { received: true, duplicate: false, verified: body.outcome === 'SUCCESS' },
        }),
      });
    });

    await page.route(`**/api/v1/customer/bookings/${BOOKING_ID}/payment/verify`, async (route) => {
      const body = route.request().postDataJSON() as { providerReference?: string };
      const ref = body.providerReference ?? `SCXTX-ATTEMPT-${paymentCount}`;
      const outcome = simulatedOutcomeByRef[ref] ?? 'FAILED';

      if (outcome === 'SUCCESS') {
        bookingStatus = 'CONFIRMED';
        paymentStatus = 'PAID';
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              verified: true,
              bookingId: BOOKING_ID,
              bookingReference: BOOKING_REF,
              bookingStatus: 'CONFIRMED',
              paymentId: PAYMENT_ID_2,
              paymentStatus: 'PAID',
              amount: '495.00',
              currency: 'BDT',
              provider: 'sandbox_test',
              providerReference: ref,
              requiresManualReview: false,
              message: 'Payment verified and booking confirmed.',
            },
          }),
        });
        return;
      }

      paymentStatus = 'FAILED';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            verified: false,
            bookingId: BOOKING_ID,
            bookingReference: BOOKING_REF,
            bookingStatus: 'PENDING',
            paymentId: PAYMENT_ID_1,
            paymentStatus: 'FAILED',
            amount: '495.00',
            currency: 'BDT',
            provider: 'sandbox_test',
            providerReference: ref,
            requiresManualReview: false,
            message: 'Simulated gateway decline in sandbox test mode.',
          },
        }),
      });
    });

    // 1. Hold seat on seat map & apply DHAKA10 promo code
    await page.goto(`/showtimes/${SHOWTIME_ID}/seats`);
    await page.getByRole('button', { name: /Seat C-A1/ }).click();
    await page.getByRole('button', { name: 'Hold 1 Seat Temporarily' }).click();
    await expect(page.getByText('Temporary Seat Hold')).toBeVisible();

    await page.getByLabel('Promo Code (Optional)').fill('DHAKA10');
    await page.getByRole('button', { name: 'Apply' }).click();
    await expect(page.getByText('Discount (DHAKA10)')).toBeVisible();
    await expect(page.getByText('BDT 495.00')).toBeVisible();

    // 2. Convert hold -> PENDING booking -> navigate to /checkout/[bookingId]
    await page.getByRole('button', { name: 'Continue to Booking Summary' }).click();
    await page.waitForURL(new RegExp(`/checkout/${BOOKING_ID}`));
    expect(createBookingIdempotencyKey).toBeTruthy();

    await expect(page.getByRole('heading', { name: 'Review Booking & Checkout' })).toBeVisible();
    await expect(page.getByText(`Ref: ${BOOKING_REF}`)).toBeVisible();
    await expect(page.getByText('BDT 495.00').first()).toBeVisible();
    await expect(page.getByText('Sandbox Test Mode', { exact: true })).toBeVisible();

    // 3. Require confirmation checkbox & initiate failed payment first
    const payButton = page.getByRole('button', { name: 'Pay BDT 495.00' });
    await expect(payButton).toBeDisabled();
    await page.getByRole('checkbox').check();
    await expect(payButton).toBeEnabled();

    await payButton.click();
    await page.waitForURL(/\/payment\/sandbox-gateway/);
    expect(createPaymentIdempotencyKey).toBeTruthy();

    await page.getByRole('button', { name: 'Simulate Payment Decline' }).click();
    await page.waitForURL(/\/payment\/failed/);
    await expect(page.getByRole('heading', { name: 'Payment Not Completed' })).toBeVisible();

    // 4. Retry payment on checkout & approve sandbox transaction
    await page.getByRole('link', { name: 'Retry Payment on Checkout' }).click();
    await page.waitForURL(new RegExp(`/checkout/${BOOKING_ID}`));
    await page.getByRole('radio', { name: /Card Payment/ }).click();
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Pay BDT 495.00' }).click();
    await page.waitForURL(/\/payment\/sandbox-gateway/);

    await page.getByRole('button', { name: 'Approve Sandbox Payment' }).click();
    await page.waitForURL(new RegExp(`/payment/success\\?bookingId=${BOOKING_ID}`));
    await expect(page.getByRole('heading', { name: 'Booking Confirmed' })).toBeVisible();
    await expect(page.getByText(BOOKING_REF)).toBeVisible();
    await expect(page.getByText('Seats: C-A1')).toBeVisible();

    // 5. Inspect customer booking detail & history in account portal + zero localStorage
    await page.getByRole('link', { name: 'View Booking Receipt & History' }).click();
    await page.waitForURL(new RegExp(`/account/bookings/${BOOKING_ID}`));
    await expect(page.getByRole('heading', { name: `Booking ${BOOKING_REF}` })).toBeVisible();
    await expect(page.getByText('Payment Attempts')).toBeVisible();
    await expect(page.getByText('Booking Status Timeline')).toBeVisible();

    await page.goto('/account/bookings');
    await expect(page.getByRole('heading', { name: 'My Bookings' })).toBeVisible();
    await expect(page.getByText(BOOKING_REF)).toBeVisible();

    const localStorageKeys = await page.evaluate(() => Object.keys(window.localStorage));
    expect(localStorageKeys).toEqual([]);

    // 6. Verify 390px mobile zero horizontal overflow on checkout route
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/checkout/${BOOKING_ID}`);
    await expect(page.getByRole('heading', { name: 'Review Booking & Checkout' })).toBeVisible();
    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(hasOverflow).toBe(false);
  });
});
