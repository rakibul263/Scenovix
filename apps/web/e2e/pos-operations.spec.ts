import { expect, type Page, test } from '@playwright/test';
import type {
  BookingDetailDto,
  CashierShiftDto,
  PosCreateSaleResponseDto,
  PosDashboardSummaryDto,
  PosReceiptDto,
  PosSaleQuoteResponseDto,
  PosShiftDetailDto,
  PosShowtimeSummaryDto,
  PosTerminalDto,
  SeatHoldGroupDto,
  ShowtimeSeatMapResponseDto,
} from '@scenovix/shared';

const BRANCH_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const TERMINAL_ID = '11111111-1111-4111-8111-111111111101';
const SHIFT_ID = '22222222-2222-4222-8222-222222222201';
const SHOWTIME_ID = 'ffffffff-ffff-4fff-8fff-fffffffffff1';
const HOLD_GROUP_ID = '99999999-9999-4999-8999-999999999901';
const BOOKING_ID = '77777777-7777-4777-8777-777777777701';
const EMPLOYEE_ID = '33333333-3333-4333-8333-333333333301';

function buildShift(status: 'OPEN' | 'RECONCILED', cashSales = '0.00'): PosShiftDetailDto {
  const expected =
    status === 'OPEN' ? (100 + Number(cashSales)).toFixed(2) : (100 + Number(cashSales)).toFixed(2);
  return {
    id: SHIFT_ID,
    branchId: BRANCH_ID,
    branchName: 'Dhaka Gulshan Plex',
    terminalId: TERMINAL_ID,
    terminalCode: 'POS-01-A',
    terminalName: 'Branch 01 Counter A',
    employeeId: EMPLOYEE_ID,
    employeeName: 'Jordan Lee',
    employeeEmail: 'cashier.br01@scenovix.local',
    status,
    openingCashBalance: '100.00',
    closingCashBalance: status === 'RECONCILED' ? expected : null,
    cashSalesTotal: cashSales,
    cardSalesTotal: '0.00',
    mobileSalesTotal: '0.00',
    otherSalesTotal: '0.00',
    cashRefundsTotal: '0.00',
    cashAdjustmentsTotal: '0.00',
    expectedCashInDrawer: expected,
    transactionCount: Number(cashSales) > 0 ? 1 : 0,
    currency: 'BDT',
    openingNotes: 'Morning drawer float',
    closingNotes: status === 'RECONCILED' ? 'Balanced drawer' : null,
    approvalStatus: 'NOT_REQUIRED',
    approvedByUserId: null,
    approvedByName: null,
    approvedAt: null,
    approvalNotes: null,
    openedAt: new Date().toISOString(),
    closedAt: status === 'RECONCILED' ? new Date().toISOString() : null,
    reconciliation:
      status === 'RECONCILED'
        ? {
            id: '44444444-4444-4444-8444-444444444401',
            shiftId: SHIFT_ID,
            branchId: BRANCH_ID,
            reconciledBy: EMPLOYEE_ID,
            reconciledByName: 'Jordan Lee',
            expectedCash: expected,
            actualCash: expected,
            difference: '0.00',
            currency: 'BDT',
            status: 'BALANCED',
            notes: 'Balanced',
            reconciledAt: new Date().toISOString(),
          }
        : null,
    adjustments: [],
  };
}

function buildSeatMap(state: 'AVAILABLE' | 'HELD' | 'SOLD'): ShowtimeSeatMapResponseDto {
  const nowIso = new Date().toISOString();
  return {
    showtime: {
      id: SHOWTIME_ID,
      movieId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
      movieTitle: 'Orbital Horizon',
      movieSlug: 'orbital-horizon',
      durationMinutes: 142,
      branchId: BRANCH_ID,
      branchName: 'Dhaka Gulshan Plex',
      branchTimezone: 'Asia/Dhaka',
      cinemaId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
      cinemaName: 'Scenovix Gulshan 5',
      screenId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
      screenName: 'IMAX 1',
      screenType: 'IMAX',
      layoutVersionId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
      layoutVersionNumber: 1,
      layoutVersionName: 'v1 Standard',
      stageWidth: 100,
      stageDepth: 100,
      screenWidth: 18,
      screenHeight: 10,
      orientation: 'TOP',
      coordinateUnit: 'NORMALIZED',
      maxSeatsPerBooking: 6,
      holdDurationSeconds: 600,
      maxHoldExtensions: 2,
      serverNow: nowIso,
      startTime: '2026-12-20T14:00:00.000Z',
      endTime: '2026-12-20T16:22:00.000Z',
      localDate: '2026-12-20',
      localStartTime: '20:00',
      localEndTime: '22:22',
      status: 'PUBLISHED',
      inventoryVersion: state === 'AVAILABLE' ? 1 : state === 'HELD' ? 2 : 3,
    },
    summary: {
      totalSeats: 1,
      availableSeats: state === 'AVAILABLE' ? 1 : 0,
      heldSeats: state === 'HELD' ? 1 : 0,
      soldSeats: state === 'SOLD' ? 1 : 0,
      blockedSeats: 0,
      unavailableSeats: 0,
    },
    categories: [
      { id: 'cat-std', code: 'STANDARD', name: 'Standard', colorHex: '#38bdf8', isSellable: true },
    ],
    sections: [
      {
        id: 'sec-c',
        name: 'Center',
        sectionCode: 'C',
        sectionType: 'CENTER',
        displayOrder: 0,
        xPosition: 20,
        yPosition: 20,
        width: 60,
        height: 40,
        rows: [
          {
            id: 'row-a',
            rowLabel: 'A',
            rowOrder: 0,
            xPosition: 25,
            yPosition: 28,
            elevationZ: 1,
            seatSpacing: 6,
            rowSpacing: 10,
            alignment: 'CENTER',
            seats: [
              {
                showtimeSeatId: 'ss-1',
                seatId: 'seat-a1',
                seatLabel: 'A1',
                seatNumber: 1,
                rowId: 'row-a',
                rowLabel: 'A',
                sectionId: 'sec-c',
                sectionCode: 'C',
                sectionName: 'Center',
                categoryId: 'cat-std',
                categoryCode: 'STANDARD',
                categoryName: 'Standard',
                categoryColorHex: '#38bdf8',
                xPosition: 45,
                yPosition: 40,
                zPosition: 1,
                rotation: 0,
                isAccessible: false,
                accessibilityType: null,
                companionSeatLabel: null,
                state,
                price: '400.00',
                currency: 'BDT',
                holdExpiresAt:
                  state === 'HELD' ? new Date(Date.now() + 300_000).toISOString() : null,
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

async function mockPosSession(page: Page) {
  let activeShift: PosShiftDetailDto | null = null;
  let seatState: 'AVAILABLE' | 'HELD' | 'SOLD' = 'AVAILABLE';
  let saleCreated = false;
  let printCount = 0;

  const terminal: PosTerminalDto = {
    id: TERMINAL_ID,
    branchId: BRANCH_ID,
    terminalCode: 'POS-01-A',
    name: 'Branch 01 Counter A',
    isActive: true,
    allowConcurrentShifts: false,
    printerConfig: { paperWidth: '80mm', footerNote: 'Thank you for visiting Scenovix.' },
    deviceMetadata: null,
    lastHeartbeatAt: new Date().toISOString(),
    activeShift: null,
  };

  const showtimeSummary: PosShowtimeSummaryDto = {
    id: SHOWTIME_ID,
    branchId: BRANCH_ID,
    branchName: 'Dhaka Gulshan Plex',
    branchCurrency: 'BDT',
    branchTimezone: 'Asia/Dhaka',
    cinemaId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
    cinemaName: 'Scenovix Gulshan 5',
    screenId: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
    screenName: 'IMAX 1',
    screenType: 'IMAX',
    movieId: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
    movieTitle: 'Orbital Horizon',
    posterUrl: null,
    durationMinutes: 142,
    ageRating: 'PG-13',
    startTime: '2026-12-20T14:00:00.000Z',
    endTime: '2026-12-20T16:22:00.000Z',
    basePrice: '400.00',
    pricingCurrency: 'BDT',
    language: 'English',
    availableSeatCount: 1,
    heldSeatCount: 0,
    soldSeatCount: 0,
    totalSeatCount: 1,
    status: 'PUBLISHED',
  };

  await page.route('**/api/v1/auth/employee/login', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          accessToken: 'pos-employee-jwt',
          expiresInSeconds: 600,
          csrfToken: 'csrf-pos-token',
          user: {
            id: EMPLOYEE_ID,
            email: 'cashier.br01@scenovix.local',
            phone: null,
            status: 'ACTIVE',
            firstName: 'Jordan',
            lastName: 'Lee',
            displayName: 'Jordan Lee',
            emailVerifiedAt: new Date().toISOString(),
            roles: ['CASHIER'],
            permissions: [
              'pos.dashboard.view',
              'pos.sales.create',
              'pos.sales.view',
              'pos.sales.cancel',
              'pos.receipts.print',
              'pos.shifts.open',
              'pos.shifts.close',
              'pos.shifts.view',
              'pos.terminals.view',
              'seating.view',
              'ticket.sell',
            ],
            assignedBranches: [BRANCH_ID],
            sessionId: '55555555-5555-4555-8555-555555555501',
            portal: 'EMPLOYEE',
          },
        },
      }),
    });
  });

  await page.route('**/api/v1/pos/dashboard*', async (route) => {
    const dashboard: PosDashboardSummaryDto = {
      branchId: BRANCH_ID,
      branchName: 'Dhaka Gulshan Plex',
      branchCode: 'BR-01',
      branchCurrency: 'BDT',
      branchTimezone: 'Asia/Dhaka',
      dateLabel: '2026-12-20',
      todayGrossSales: saleCreated ? '440.00' : '0.00',
      todayCashSales: saleCreated ? '440.00' : '0.00',
      todayCardSales: '0.00',
      todayMobileSales: '0.00',
      todayOtherSales: '0.00',
      todayRefundsTotal: '0.00',
      todayNetSales: saleCreated ? '440.00' : '0.00',
      todayTransactions: saleCreated ? 1 : 0,
      todayTicketsSold: saleCreated ? 1 : 0,
      activeShift,
      openShiftsCount: activeShift ? 1 : 0,
      upcomingShowtimes: [showtimeSummary],
      recentSales: [],
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: dashboard }),
    });
  });

  await page.route('**/api/v1/pos/terminals*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { branchId: BRANCH_ID, terminals: [terminal] } }),
    });
  });

  await page.route('**/api/v1/pos/shifts/active*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { branchId: BRANCH_ID, shift: activeShift } }),
    });
  });

  await page.route('**/api/v1/pos/shifts/open', async (route) => {
    activeShift = buildShift('OPEN');
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: activeShift }),
    });
  });

  await page.route(`**/api/v1/pos/shifts/${SHIFT_ID}/close`, async (route) => {
    activeShift = buildShift('RECONCILED', saleCreated ? '440.00' : '0.00');
    const closed = activeShift;
    activeShift = null;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: closed }),
    });
  });

  await page.route(`**/api/v1/pos/shifts/${SHIFT_ID}`, async (route) => {
    const target = activeShift ?? buildShift('RECONCILED', saleCreated ? '440.00' : '0.00');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: target }),
    });
  });

  await page.route(/\/api\/v1\/pos\/shifts(\?|$)/, async (route) => {
    const items: CashierShiftDto[] = activeShift
      ? [activeShift]
      : [buildShift('RECONCILED', saleCreated ? '440.00' : '0.00')];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: { items, meta: { page: 1, limit: 25, totalItems: items.length, totalPages: 1 } },
      }),
    });
  });

  await page.route(/\/api\/v1\/pos\/showtimes(\/|\?|$)/, async (route) => {
    if (route.request().url().endsWith('/seats')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: buildSeatMap(seatState) }),
      });
      return;
    }
    if (route.request().url().endsWith('/holds') && route.request().method() === 'POST') {
      seatState = 'HELD';
      const hold: SeatHoldGroupDto = {
        holdGroupId: HOLD_GROUP_ID,
        showtimeId: SHOWTIME_ID,
        branchId: BRANCH_ID,
        channel: 'POS',
        status: 'ACTIVE',
        extensionCount: 0,
        inventoryVersion: 2,
        expiresAt: new Date(Date.now() + 600_000).toISOString(),
        maxExpiresAt: new Date(Date.now() + 900_000).toISOString(),
        totalAmount: '400.00',
        currency: 'BDT',
        seats: [
          {
            id: 'hold-1',
            holdGroupId: HOLD_GROUP_ID,
            showtimeId: SHOWTIME_ID,
            showtimeSeatId: 'ss-1',
            seatId: 'seat-a1',
            seatLabel: 'A1',
            categoryName: 'Standard',
            price: '400.00',
            currency: 'BDT',
            channel: 'POS',
            status: 'ACTIVE',
            extensionCount: 0,
            expiresAt: new Date(Date.now() + 600_000).toISOString(),
            maxExpiresAt: new Date(Date.now() + 900_000).toISOString(),
            releasedAt: null,
            consumedAt: null,
            createdAt: new Date().toISOString(),
          },
        ],
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: hold }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          branchId: BRANCH_ID,
          branchName: 'Dhaka Gulshan Plex',
          branchCurrency: 'BDT',
          branchTimezone: 'Asia/Dhaka',
          showtimes: [showtimeSummary],
        },
      }),
    });
  });

  await page.route('**/api/v1/pos/sales/quote', async (route) => {
    const quote: PosSaleQuoteResponseDto = {
      showtimeId: SHOWTIME_ID,
      branchId: BRANCH_ID,
      branchCurrency: 'BDT',
      holdGroupId: HOLD_GROUP_ID,
      holdExpiresAt: new Date(Date.now() + 600_000).toISOString(),
      breakdown: {
        seatCount: 1,
        seatSubtotal: '400.00',
        categoryAdjustmentSummary: '1 seat(s)',
        discountAmount: '0.00',
        appliedDiscount: null,
        serviceFeeAmount: '0.00',
        taxRatePercent: '10.00',
        taxAmount: '40.00',
        totalAmount: '440.00',
        currency: 'BDT',
        pricingRuleNotes: [],
      },
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: quote }),
    });
  });

  const buildBookingDetail = (): BookingDetailDto => ({
    id: BOOKING_ID,
    bookingReference: 'SCX-POS111-9988',
    receiptNumber: 'RCP-POS111-9988',
    holdGroupId: HOLD_GROUP_ID,
    layoutVersionId: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
    status: 'CONFIRMED',
    paymentStatus: 'PAID',
    channel: 'POS',
    movieTitle: 'Orbital Horizon',
    posterUrl: null,
    branchId: BRANCH_ID,
    branchName: 'Dhaka Gulshan Plex',
    branchTimezone: 'Asia/Dhaka',
    cinemaName: 'Scenovix Gulshan 5',
    screenName: 'IMAX 1',
    showtimeId: SHOWTIME_ID,
    showtimeStart: '2026-12-20T14:00:00.000Z',
    showtimeEnd: '2026-12-20T16:22:00.000Z',
    seatCount: 1,
    seatLabels: ['A1'],
    customerNameSnapshot: 'Walk-in Guest',
    customerEmailSnapshot: null,
    customerPhoneSnapshot: null,
    subtotal: '400.00',
    discountAmount: '0.00',
    serviceFeeAmount: '0.00',
    taxAmount: '40.00',
    totalAmount: '440.00',
    currency: 'BDT',
    priceBreakdown: {
      seatCount: 1,
      seatSubtotal: '400.00',
      categoryAdjustmentSummary: '1 seat(s)',
      discountAmount: '0.00',
      appliedDiscount: null,
      serviceFeeAmount: '0.00',
      taxRatePercent: '10.00',
      taxAmount: '40.00',
      totalAmount: '440.00',
      currency: 'BDT',
      pricingRuleNotes: [],
    },
    cancellationPolicy: {
      allowCustomerCancellation: false,
      cancellationCutoffMinutes: 0,
      automaticRefundSupported: false,
      policySummary: 'Counter policy',
    },
    requiresManualReview: false,
    reconciliationNote: null,
    expiresAt: null,
    confirmedAt: new Date().toISOString(),
    cancelledAt: null,
    createdAt: new Date().toISOString(),
    serverNow: new Date().toISOString(),
    checkoutOptions: {
      configured: true,
      activeProvider: 'sandbox_test',
      providerLabel: 'Sandbox Test',
      isSandboxMode: true,
      supportedMethods: [],
      notice: null,
    },
    seats: [
      {
        id: 'bs-1',
        seatId: 'seat-a1',
        showtimeSeatId: 'ss-1',
        seatLabel: 'A1',
        rowLabel: 'A',
        sectionName: 'Center',
        categoryName: 'Standard',
        unitPrice: '400.00',
        ticketPrice: '400.00',
        currency: 'BDT',
      },
    ],
    payments: [],
    refunds: [],
    statusHistory: [],
  });

  await page.route('**/api/v1/pos/sales', async (route) => {
    if (route.request().method() === 'POST') {
      saleCreated = true;
      seatState = 'SOLD';
      activeShift = buildShift('OPEN', '440.00');
      const resPayload: PosCreateSaleResponseDto = {
        sale: buildBookingDetail(),
        receiptNumber: 'RCP-POS111-9988',
        amountTendered: '500.00',
        changeGiven: '60.00',
        paymentActionRequired: false,
        gatewayUrl: null,
        gatewaySessionKey: null,
        activeShift,
      };
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: resPayload }),
      });
      return;
    }
    await route.continue();
  });

  await page.route('**/api/v1/pos/sales?*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          items: saleCreated
            ? [
                {
                  bookingId: BOOKING_ID,
                  bookingReference: 'SCX-POS111-9988',
                  receiptNumber: 'RCP-POS111-9988',
                  status: 'CONFIRMED',
                  paymentStatus: 'PAID',
                  paymentMethod: 'CASH',
                  amountPaid: '440.00',
                  amountTendered: '500.00',
                  changeGiven: '60.00',
                  currency: 'BDT',
                  seatCount: 1,
                  seatLabels: ['A1'],
                  movieTitle: 'Orbital Horizon',
                  cinemaName: 'Scenovix Gulshan 5',
                  screenName: 'IMAX 1',
                  showtimeStart: '2026-12-20T14:00:00.000Z',
                  customerName: 'Walk-in Guest',
                  customerPhone: null,
                  cashierName: 'Jordan Lee',
                  terminalCode: 'POS-01-A',
                  cashierShiftId: SHIFT_ID,
                  createdAt: new Date().toISOString(),
                  confirmedAt: new Date().toISOString(),
                },
              ]
            : [],
          meta: { page: 1, limit: 20, totalItems: saleCreated ? 1 : 0, totalPages: 1 },
        },
      }),
    });
  });

  await page.route(new RegExp(`/api/v1/pos/receipts/${BOOKING_ID}(/print)?$`), async (route) => {
    if (route.request().url().endsWith('/print')) {
      printCount += 1;
    }
    const receipt: PosReceiptDto = {
      bookingId: BOOKING_ID,
      bookingReference: 'SCX-POS111-9988',
      receiptNumber: 'RCP-POS111-9988',
      branchId: BRANCH_ID,
      branchName: 'Dhaka Gulshan Plex',
      branchAddress: '45 Gulshan Avenue, Dhaka',
      branchPhone: '+8801700000001',
      cinemaName: 'Scenovix Gulshan 5',
      screenName: 'IMAX 1',
      movieTitle: 'Orbital Horizon',
      showtimeStart: '2026-12-20T14:00:00.000Z',
      branchTimezone: 'Asia/Dhaka',
      terminalCode: 'POS-01-A',
      terminalName: 'Branch 01 Counter A',
      cashierName: 'Jordan Lee',
      cashierShiftId: SHIFT_ID,
      customerName: 'Walk-in Guest',
      customerPhone: null,
      customerEmail: null,
      seats: [
        {
          seatLabel: 'A1',
          rowLabel: 'A',
          sectionName: 'Center',
          categoryName: 'Standard',
          unitPrice: '400.00',
          finalPrice: '400.00',
        },
      ],
      subtotal: '400.00',
      discountAmount: '0.00',
      serviceFeeAmount: '0.00',
      taxAmount: '40.00',
      totalAmount: '440.00',
      currency: 'BDT',
      paymentMethod: 'CASH',
      paymentStatus: 'PAID',
      amountTendered: '500.00',
      changeGiven: '60.00',
      bookingStatus: 'CONFIRMED',
      issuedAt: new Date().toISOString(),
      footerNote: 'Thank you for visiting Scenovix.',
      defaultPaperWidth: '80mm',
      printCount,
      printHistory:
        printCount > 0
          ? [
              {
                id: 'pr-1',
                copyNumber: 1,
                isReprint: false,
                paperWidth: '80mm',
                reason: null,
                printedByUserId: EMPLOYEE_ID,
                printedByName: 'Jordan Lee',
                terminalCode: 'POS-01-A',
                printedAt: new Date().toISOString(),
              },
            ]
          : [],
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: receipt }),
    });
  });
}

test.describe('Phase 11 Branch POS UI End-to-End Flows', () => {
  test('completes employee sign-in, shift open, seat hold, cash tender sale with change, printable receipt, sales history, and balanced shift closure', async ({
    page,
  }) => {
    await mockPosSession(page);

    // 1. Sign in via /employee/login -> lands on /pos/dashboard
    await page.goto('/employee/login');
    await page.getByLabel('Email or phone').fill('cashier.br01@scenovix.local');
    await page.getByLabel('Password', { exact: true }).fill('StrongPass!123');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await page.waitForURL('**/pos/dashboard');
    await expect(page.getByRole('heading', { name: 'Branch POS Overview' })).toBeVisible();

    // 2. Open cashier shift from /pos/shifts/open
    await page.getByRole('link', { name: 'Open Shift', exact: true }).click();
    await page.waitForURL('**/pos/shifts/open');
    await page.getByLabel('Opening Cash Balance').fill('100.00');
    await page.getByRole('button', { name: 'Open Cashier Shift' }).click();

    await page.waitForURL(`**/pos/shifts/${SHIFT_ID}`);
    await expect(page.getByText('Expected Cash in Drawer')).toBeVisible();

    // 3. Navigate to Counter Sale Desk, select seat A1, lock hold, pay cash 500.00 -> change 60.00
    await page.getByRole('link', { name: 'Counter Sale Desk' }).click();
    await page.waitForURL('**/pos/sales/new');

    await page.locator('[data-seat-id="seat-a1"]').click();
    await page.getByRole('button', { name: /Hold Selected Seats/i }).click();
    await expect(page.getByText(/Total Due/i)).toBeVisible();

    await page.getByLabel(/Cash Tendered/i).fill('500.00');
    await expect(page.getByText('BDT 60.00')).toBeVisible();
    await page.getByRole('button', { name: /Collect BDT 440\.00/i }).click();

    await expect(page.getByText(/Ticket Sale Confirmed/i)).toBeVisible();
    await expect(page.getByText(/Change: 60\.00/i)).toBeVisible();

    // 4. Open Receipt View, test print logging without actual hardware blocker
    await page.getByRole('link', { name: /Print Receipt/i }).click();
    await page.waitForURL(`**/pos/receipts?bookingId=${BOOKING_ID}`);
    await expect(page.locator('.pos-receipt-printable').getByText('RCP-POS111-9988')).toBeVisible();
    await page.evaluate(() => {
      window.print = () => {};
    });
    await page.getByRole('button', { name: 'Print Receipt' }).click();
    await expect(page.getByText(/Logged Receipt Copy #1/i)).toBeVisible();

    // 5. Verify Sales History shows confirmed cash sale
    await page.getByRole('link', { name: 'Counter Sales' }).click();
    await page.waitForURL('**/pos/sales');
    await expect(page.getByText('SCX-POS111-9988')).toBeVisible();

    // 6. Close Shift balanced (540.00)
    await page.getByRole('link', { name: 'Cashier Shifts' }).click();
    await page.waitForURL('**/pos/shifts');
    await page.getByRole('link', { name: /Drawer & Close Shift/i }).click();
    await page.waitForURL(`**/pos/shifts/${SHIFT_ID}`);
    await page.getByLabel(/Actual Counted Cash/i).fill('540.00');
    await page.getByRole('button', { name: /Close Shift & Submit Reconciliation/i }).click();
    await expect(page.getByText(/Shift closed and auto-reconciled/i)).toBeVisible();
  });
});
