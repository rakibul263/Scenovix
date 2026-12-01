import { expect, type Page, test } from '@playwright/test';
import type {
  BookingDetailDto,
  CustomerTicketDetailDto,
  CustomerTicketSummaryDto,
  PosTicketLookupItemDto,
  PosTicketScanLogDto,
  PosTicketVerificationResultDto,
} from '@scenovix/shared';

const BRANCH_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const BOOKING_ID = '77777777-7777-4777-8777-777777777701';
const TICKET_ID = '88888888-8888-4888-8888-888888888801';
const QR_TOKEN = 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-AaBb';
const QR_URL = `http://localhost:3000/ticket/verify/${QR_TOKEN}`;

function buildCustomerTicketDetail(
  status: 'ISSUED' | 'CHECKED_IN' = 'ISSUED',
): CustomerTicketDetailDto {
  const showStart = new Date(Date.now() + 15 * 60_000).toISOString();
  const showEnd = new Date(Date.now() + 135 * 60_000).toISOString();
  return {
    id: TICKET_ID,
    ticketNumber: 'TCK-7F91AB20C1',
    bookingId: BOOKING_ID,
    bookingReference: 'SCX-P12E2E-1001',
    channel: 'ONLINE',
    status,
    movieTitle: 'Nebula Premiere',
    posterUrl: null,
    branchId: BRANCH_ID,
    branchName: 'Dhaka Gulshan Plex',
    branchTimezone: 'Asia/Dhaka',
    cinemaName: 'Starlight Main',
    screenName: 'IMAX Hall 1',
    showtimeId: 'ffffffff-ffff-4fff-8fff-fffffffffff1',
    showtimeStart: showStart,
    showtimeEnd: showEnd,
    seatLabel: 'A1',
    seatCategory: 'Standard',
    issuedAt: new Date().toISOString(),
    checkedInAt: status === 'CHECKED_IN' ? new Date().toISOString() : null,
    guestName: 'Amina Rahman',
    qrPayload: status === 'ISSUED' ? QR_URL : null,
    entryInstructions: 'Arrive 15 minutes early with digital QR ready.',
    entryWindowOpenAt: new Date(Date.now() - 30 * 60_000).toISOString(),
    entryWindowCloseAt: showEnd,
    revocationReason: null,
    cancelledAt: null,
    refundedAt: null,
    expiredAt: null,
    voidedAt: null,
  };
}

async function setupCustomerTicketMocks(page: Page) {
  const ticketDetail = buildCustomerTicketDetail('ISSUED');
  const ticketSummary: CustomerTicketSummaryDto = { ...ticketDetail };

  const bookingDetail: BookingDetailDto = {
    id: BOOKING_ID,
    bookingReference: 'SCX-P12E2E-1001',
    receiptNumber: null,
    holdGroupId: null,
    layoutVersionId: null,
    customerNameSnapshot: 'Amina Rahman',
    customerEmailSnapshot: 'amina@scenovix.local',
    customerPhoneSnapshot: null,
    channel: 'ONLINE',
    status: 'CONFIRMED',
    paymentStatus: 'PAID',
    branchId: BRANCH_ID,
    branchName: 'Dhaka Gulshan Plex',
    branchTimezone: 'Asia/Dhaka',
    cinemaName: 'Starlight Main',
    screenName: 'IMAX Hall 1',
    showtimeId: ticketDetail.showtimeId,
    movieTitle: 'Nebula Premiere',
    posterUrl: null,
    showtimeStart: ticketDetail.showtimeStart,
    showtimeEnd: ticketDetail.showtimeEnd,
    seatCount: 1,
    subtotal: '400.00',
    discountAmount: '0.00',
    serviceFeeAmount: '20.00',
    taxAmount: '40.00',
    totalAmount: '460.00',
    currency: 'BDT',
    priceBreakdown: {
      seatCount: 1,
      seatSubtotal: '400.00',
      categoryAdjustmentSummary: 'Standard (1)',
      discountAmount: '0.00',
      appliedDiscount: null,
      serviceFeeAmount: '20.00',
      taxRatePercent: '10.00',
      taxAmount: '40.00',
      totalAmount: '460.00',
      currency: 'BDT',
      pricingRuleNotes: [],
    },
    seatLabels: ['A1'],
    seats: [
      {
        id: 'bs-1',
        seatId: 'seat-a1',
        showtimeSeatId: 'ss-a1',
        seatLabel: 'A1',
        rowLabel: 'A',
        sectionName: 'Center',
        categoryName: 'Standard',
        unitPrice: '400.00',
        ticketPrice: '400.00',
        currency: 'BDT',
      },
    ],
    requiresManualReview: false,
    reconciliationNote: null,
    cancellationPolicy: {
      allowCustomerCancellation: true,
      cancellationCutoffMinutes: 60,
      automaticRefundSupported: true,
      policySummary: 'Refund allowed up to 60 minutes prior.',
    },
    expiresAt: null,
    confirmedAt: new Date().toISOString(),
    cancelledAt: null,
    createdAt: new Date().toISOString(),
    payments: [],
    refunds: [],
    statusHistory: [],
    serverNow: new Date().toISOString(),
    checkoutOptions: {
      configured: true,
      activeProvider: 'sandbox_test',
      providerLabel: 'Sandbox Test',
      isSandboxMode: true,
      supportedMethods: [],
      notice: null,
    },
  };

  const customerAuthPayload = {
    accessToken: 'cust-e2e-jwt',
    expiresInSeconds: 600,
    csrfToken: 'e2e-cust-csrf',
    user: {
      id: '44444444-4444-4444-8444-444444444401',
      email: 'amina@scenovix.local',
      phone: null,
      status: 'ACTIVE',
      firstName: 'Amina',
      lastName: 'Rahman',
      displayName: 'Amina Rahman',
      emailVerifiedAt: new Date().toISOString(),
      roles: ['CUSTOMER'],
      permissions: ['booking.view', 'ticket.view'],
      assignedBranches: [],
      sessionId: 'sess-cust-1',
      portal: 'CUSTOMER',
    },
  };

  await page.route('**/api/v1/auth/customer/refresh', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: customerAuthPayload }),
    });
  });

  await page.route('**/api/v1/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: { user: customerAuthPayload.user },
      }),
    });
  });

  await page.route(`**/api/v1/customer/bookings/${BOOKING_ID}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: bookingDetail }),
    });
  });

  await page.route(`**/api/v1/customer/tickets/booking/${BOOKING_ID}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          bookingId: BOOKING_ID,
          bookingReference: 'SCX-P12E2E-1001',
          tickets: [ticketDetail],
        },
      }),
    });
  });

  await page.route('**/api/v1/customer/tickets', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [ticketSummary] }),
    });
  });

  await page.route(`**/api/v1/customer/tickets/${TICKET_ID}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: ticketDetail }),
    });
  });

  await page.route(`**/api/v1/public/tickets/verify/${QR_TOKEN}`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          valid: true,
          resultCode: 'VALID',
          message: 'Valid unredeemed Scenovix digital ticket. Present to staff at cinema entry.',
          ticketStatus: 'ISSUED',
          ticketNumber: 'TCK-7F91AB20C1',
          bookingReference: 'SCX-P12E2E-1001',
          movieTitle: 'Nebula Premiere',
          branchName: 'Dhaka Gulshan Plex',
          cinemaName: 'Starlight Main',
          screenName: 'IMAX Hall 1',
          showtimeStart: ticketDetail.showtimeStart,
          branchTimezone: 'Asia/Dhaka',
          seatLabel: 'A1',
          seatCategory: 'Standard',
          entryWindowOpenAt: ticketDetail.entryWindowOpenAt,
          entryWindowCloseAt: ticketDetail.entryWindowCloseAt,
        },
      }),
    });
  });
}

async function setupPosScannerMocks(page: Page) {
  let ticketCheckedIn = false;

  const employeeAuthPayload = {
    accessToken: 'pos-gate-jwt',
    expiresInSeconds: 600,
    csrfToken: 'e2e-emp-csrf',
    user: {
      id: '33333333-3333-4333-8333-333333333301',
      email: 'gate.br01@scenovix.local',
      phone: null,
      status: 'ACTIVE',
      firstName: 'Rafiq',
      lastName: 'Uddin',
      displayName: 'Rafiq Uddin',
      emailVerifiedAt: new Date().toISOString(),
      roles: ['TICKET_OPERATOR'],
      permissions: [
        'pos.dashboard.view',
        'ticket.scan',
        'ticket.view',
        'ticket.history.view',
        'ticket.void',
      ],
      assignedBranches: [
        {
          branchId: BRANCH_ID,
          branchCode: 'BR-01',
          branchName: 'Dhaka Gulshan Plex',
          employeeCode: 'EMP-GATE-01',
          employeeStatus: 'ACTIVE',
        },
      ],
      sessionId: 'sess-gate-1',
      portal: 'EMPLOYEE',
    },
  };

  await page.route('**/api/v1/auth/employee/refresh', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: employeeAuthPayload }),
    });
  });

  await page.route('**/api/v1/auth/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: { user: employeeAuthPayload.user },
      }),
    });
  });

  await page.route('**/api/v1/pos/tickets/verify', async (route) => {
    const isDuplicate = ticketCheckedIn;
    ticketCheckedIn = true;
    const payload: PosTicketVerificationResultDto = {
      valid: !isDuplicate,
      resultCode: isDuplicate ? 'ALREADY_CHECKED_IN' : 'VALID',
      message: isDuplicate
        ? 'Ticket has already been checked in and cannot be reused.'
        : 'Entry approved for seat A1.',
      verificationMethod: 'QR',
      ticketId: TICKET_ID,
      ticketNumber: 'TCK-7F91AB20C1',
      bookingReference: 'SCX-P12E2E-1001',
      ticketStatus: 'CHECKED_IN',
      movieTitle: 'Nebula Premiere',
      branchId: BRANCH_ID,
      branchName: 'Dhaka Gulshan Plex',
      cinemaName: 'Starlight Main',
      screenName: 'IMAX Hall 1',
      showtimeStart: new Date(Date.now() + 15 * 60_000).toISOString(),
      branchTimezone: 'Asia/Dhaka',
      seatLabel: 'A1',
      seatCategory: 'Standard',
      checkedInAt: new Date().toISOString(),
      entryWindowOpenAt: new Date(Date.now() - 30 * 60_000).toISOString(),
      entryWindowCloseAt: new Date(Date.now() + 135 * 60_000).toISOString(),
      scannedAt: new Date().toISOString(),
      scannedByName: 'Rafiq Uddin',
      terminalCode: null,
    };

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: payload }),
    });
  });

  await page.route('**/api/v1/pos/tickets/lookup*', async (route) => {
    const item: PosTicketLookupItemDto = {
      id: TICKET_ID,
      ticketNumber: 'TCK-7F91AB20C1',
      bookingId: BOOKING_ID,
      bookingReference: 'SCX-P12E2E-1001',
      channel: 'ONLINE',
      status: ticketCheckedIn ? 'CHECKED_IN' : 'ISSUED',
      movieTitle: 'Nebula Premiere',
      cinemaName: 'Starlight Main',
      screenName: 'IMAX Hall 1',
      showtimeId: 'ffffffff-ffff-4fff-8fff-fffffffffff1',
      showtimeStart: new Date(Date.now() + 15 * 60_000).toISOString(),
      showtimeEnd: new Date(Date.now() + 135 * 60_000).toISOString(),
      branchTimezone: 'Asia/Dhaka',
      seatLabel: 'A1',
      seatCategory: 'Standard',
      issuedAt: new Date().toISOString(),
      checkedInAt: ticketCheckedIn ? new Date().toISOString() : null,
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: [item] }),
    });
  });

  await page.route('**/api/v1/pos/tickets/scan-logs*', async (route) => {
    const logItem: PosTicketScanLogDto = {
      id: '99999999-9999-4999-8999-999999999911',
      ticketId: TICKET_ID,
      ticketNumber: 'TCK-7F91AB20C1',
      bookingReference: 'SCX-P12E2E-1001',
      branchId: BRANCH_ID,
      showtimeId: 'ffffffff-ffff-4fff-8fff-fffffffffff1',
      movieTitle: 'Nebula Premiere',
      seatLabel: 'A1',
      verificationMethod: 'QR',
      resultCode: 'VALID',
      failureReason: null,
      scannedByUserId: '33333333-3333-4333-8333-333333333301',
      scannedByName: 'Rafiq Uddin',
      terminalCode: null,
      correlationId: 'corr-1',
      scannedAt: new Date().toISOString(),
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          items: [logItem],
          meta: { page: 1, limit: 20, totalItems: 1, totalPages: 1 },
        },
      }),
    });
  });
}

test.describe('Phase 12 Digital Tickets & POS Entry Verification UI', () => {
  test('customer inspects digital QR ticket on booking detail, My Tickets page, and public verify URL', async ({
    page,
  }) => {
    await setupCustomerTicketMocks(page);

    await page.addInitScript(() => {
      document.cookie = 'scenovix_csrf_token=e2e-cust-csrf; path=/';
    });

    await page.goto(`/account/bookings/${BOOKING_ID}`);
    await expect(page.getByText('Digital QR Entry Tickets')).toBeVisible();
    await expect(page.getByText('TCK-7F91AB20C1 · Booking SCX-P12E2E-1001')).toBeVisible();
    await expect(
      page.getByRole('img', { name: /QR Code for ticket TCK-7F91AB20C1/i }),
    ).toBeVisible();

    await page.goto('/account/tickets');
    await expect(page.getByText('My Digital Tickets')).toBeVisible();
    await expect(page.getByRole('link', { name: /Open QR Ticket/i })).toBeVisible();

    await page.goto(`/ticket/verify/${QR_TOKEN}`);
    await expect(page.getByText('Scenovix Ticket Verification')).toBeVisible();
    await expect(page.getByText('Entry Approved')).toBeVisible();
    await expect(page.getByText('Nebula Premiere')).toBeVisible();
  });

  test('employee verifies QR ticket, sees duplicate rejection, enforces offline guard, and reviews manual/history pages', async ({
    page,
    context,
  }) => {
    await setupPosScannerMocks(page);

    await page.addInitScript(() => {
      document.cookie = 'scenovix_csrf_token=e2e-cust-csrf; path=/';
    });

    await page.goto('/pos/scanner');
    await expect(page.getByText('Cinema Entry QR Scanner')).toBeVisible();

    const input = page.getByLabel('Paste QR Token or Verification URL');
    await input.fill(QR_URL);
    await page.getByRole('button', { name: /^Verify$/i }).click();

    await expect(page.getByText('Entry approved for seat A1.')).toBeVisible();

    // Duplicate scan -> rejected as already checked in
    await input.fill(QR_URL);
    await page.getByRole('button', { name: /^Verify$/i }).click();
    await expect(page.getByText(/already been checked in/i)).toBeVisible();

    // Simulate offline state -> check-in disabled cleanly
    await context.setOffline(true);
    await expect(page.getByText('Scanner Offline — Check-In Blocked')).toBeVisible();
    await expect(page.getByRole('button', { name: /^Verify$/i })).toBeDisabled();
    await context.setOffline(false);

    // Navigate to manual lookup & scan history
    await page.goto('/pos/scanner/manual');
    await page.getByLabel('Search Query').fill('TCK-7F91AB20C1');
    await page.getByRole('button', { name: /Search Branch Tickets/i }).click();
    await expect(page.getByText('TCK-7F91AB20C1')).toBeVisible();

    await page.goto('/pos/scanner/history');
    await expect(page.getByText('Entry Verification Audit Trail')).toBeVisible();
    await expect(page.getByText('TCK-7F91AB20C1')).toBeVisible();
  });
});
