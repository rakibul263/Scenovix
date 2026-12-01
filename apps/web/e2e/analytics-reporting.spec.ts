import { expect, type Page, test } from '@playwright/test';
import {
  type AnalyticsOverviewDto,
  type BranchComparisonItemDto,
  PermissionCode,
  type RevenueAnalyticsDto,
  RoleCode,
} from '@scenovix/shared';

const BRANCH_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';

function buildOverview(scope: 'GLOBAL' | 'BRANCH'): AnalyticsOverviewDto {
  return {
    scope,
    fromDate: '2026-11-25',
    toDate: '2026-12-01',
    previousFromDate: '2026-11-18',
    previousToDate: '2026-11-24',
    timezone: scope === 'BRANCH' ? 'Asia/Dhaka' : 'UTC',
    branchId: scope === 'BRANCH' ? BRANCH_ID : null,
    branchName: scope === 'BRANCH' ? 'Dhaka Gulshan Plex' : null,
    totalsByCurrency: [
      {
        currency: 'BDT',
        grossRevenue: '24500.00',
        subtotalRevenue: '22000.00',
        discountTotal: '500.00',
        serviceFeeTotal: '1000.00',
        taxTotal: '2000.00',
        settledRefundsAmount: '1200.00',
        pendingRefundsAmount: '0.00',
        netRevenue: '23300.00',
        onlineRevenue: '14500.00',
        posRevenue: '10000.00',
        averageOrderValue: '612.50',
        settledBookings: 40,
        ticketsSold: 62,
        previousNetRevenue: '18640.00',
        netRevenueGrowthPct: '25.00',
      },
    ],
    kpis: {
      totalSettledBookings: 40,
      totalTicketsSold: 62,
      onlineTicketsSold: 38,
      posTicketsSold: 24,
      onlineSharePct: '61.29',
      posSharePct: '38.71',
      averageOccupancyRatePct: '74.20',
      checkInRatePct: '88.71',
      paymentSuccessRatePct: '95.24',
      refundCount: 2,
      activeShiftCount: 1,
      cashVarianceCount: 1,
      cashVarianceTotalByCurrency: [{ currency: 'BDT', netVariance: '-50.00' }],
      previousPeriod: {
        totalSettledBookings: 32,
        totalTicketsSold: 50,
        bookingGrowthPct: '25.00',
        ticketsGrowthPct: '24.00',
      },
    },
  };
}

function buildRevenue(scope: 'GLOBAL' | 'BRANCH'): RevenueAnalyticsDto {
  const overview = buildOverview(scope);
  return {
    overview,
    trend: [
      {
        bucketDate: '2026-11-30',
        currency: 'BDT',
        grossRevenue: '11500.00',
        refundsAmount: '0.00',
        netRevenue: '11500.00',
        onlineRevenue: '7000.00',
        posRevenue: '4500.00',
        bookingsCount: 18,
        ticketsSold: 28,
      },
      {
        bucketDate: '2026-12-01',
        currency: 'BDT',
        grossRevenue: '13000.00',
        refundsAmount: '1200.00',
        netRevenue: '11800.00',
        onlineRevenue: '7500.00',
        posRevenue: '5500.00',
        bookingsCount: 22,
        ticketsSold: 34,
      },
    ],
    byChannel: [
      {
        channel: 'ONLINE',
        currency: 'BDT',
        settledBookings: 24,
        ticketsSold: 38,
        grossRevenue: '14500.00',
        sharePct: '59.18',
      },
      {
        channel: 'POS',
        currency: 'BDT',
        settledBookings: 16,
        ticketsSold: 24,
        grossRevenue: '10000.00',
        sharePct: '40.82',
      },
    ],
    byPaymentMethod: [],
    byBranch: [],
  };
}

async function setupAnalyticsMocks(page: Page, scope: 'admin' | 'pos') {
  const prefix = scope === 'admin' ? 'admin' : 'pos';
  const overview = buildOverview(scope === 'admin' ? 'GLOBAL' : 'BRANCH');
  const revenue = buildRevenue(scope === 'admin' ? 'GLOBAL' : 'BRANCH');
  const branchItems: BranchComparisonItemDto[] = [
    {
      branchId: BRANCH_ID,
      branchCode: 'DHK-01',
      branchName: 'Dhaka Gulshan Plex',
      city: 'Dhaka',
      currency: 'BDT',
      timezone: 'Asia/Dhaka',
      grossRevenue: '24500.00',
      refundsAmount: '1200.00',
      netRevenue: '23300.00',
      onlineRevenue: '14500.00',
      posRevenue: '10000.00',
      settledBookings: 40,
      ticketsSold: 62,
      occupancyRatePct: '74.20',
      checkInRatePct: '88.71',
      refundRatePct: '4.90',
    },
  ];

  await page.route(`**/api/v1/${prefix}/analytics/overview**`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: overview }),
    });
  });

  await page.route(`**/api/v1/${prefix}/analytics/revenue**`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: revenue }),
    });
  });

  await page.route(`**/api/v1/${prefix}/analytics/branches**`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: branchItems }),
    });
  });

  for (const endpoint of ['movies', 'showtimes', 'payments', 'cashiers']) {
    await page.route(`**/api/v1/${prefix}/analytics/${endpoint}**`, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [] }),
      });
    });
  }

  await page.route(`**/api/v1/${prefix}/analytics/bookings**`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          fromDate: '2026-11-25',
          toDate: '2026-12-01',
          timezone: 'UTC',
          initiatedCount: 44,
          confirmedCount: 40,
          pendingCount: 1,
          expiredCount: 2,
          cancelledCount: 1,
          failedCount: 0,
          refundedCount: 1,
          partiallyRefundedCount: 1,
          conversionRatePct: '90.91',
          cancellationRatePct: '2.27',
          expirationRatePct: '4.55',
          consumedHoldsCount: 40,
          expiredHoldsCount: 2,
          byChannel: [
            {
              channel: 'ONLINE',
              initiatedCount: 28,
              confirmedCount: 24,
              conversionRatePct: '85.71',
            },
            { channel: 'POS', initiatedCount: 16, confirmedCount: 16, conversionRatePct: '100.00' },
          ],
        },
      }),
    });
  });

  await page.route(`**/api/v1/${prefix}/analytics/refunds**`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          fromDate: '2026-11-25',
          toDate: '2026-12-01',
          timezone: 'UTC',
          byCurrency: [],
          reasonsSummary: [],
          recentRefunds: [],
        },
      }),
    });
  });

  await page.route(`**/api/v1/${prefix}/analytics/checkins**`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          fromDate: '2026-11-25',
          toDate: '2026-12-01',
          timezone: 'UTC',
          issuedEligibleCount: 62,
          checkedInCount: 55,
          revokedCount: 0,
          expiredCount: 0,
          checkInRatePct: '88.71',
          scanAttemptsTotal: 56,
          validScanCount: 55,
          rejectedScanCount: 1,
          byVerificationMethod: [],
          byRejectionResult: [],
          byBranch: [],
        },
      }),
    });
  });

  const exportPath = prefix === 'admin' ? 'admin/reports/export' : 'pos/analytics/export';
  await page.route(`**/api/v1/${exportPath}**`, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/csv; charset=utf-8',
      headers: {
        'Content-Disposition': `attachment; filename="scenovix-overview-${prefix}.csv"`,
      },
      body: 'Currency,Gross Revenue\r\nBDT,24500.00',
    });
  });
}

test.describe('Phase 14 Analytics, BI Dashboards & Multi-Format Exports UI', () => {
  test.beforeEach(async ({ context }) => {
    await context.addCookies([
      {
        name: 'scenovix_csrf_token',
        value: 'mock-csrf-14',
        domain: 'localhost',
        path: '/',
      },
    ]);
  });

  test('super admin explores multi-currency KPIs, filters dates, views branch & funnel tabs, and exports reports', async ({
    page,
  }) => {
    const adminAuth = {
      accessToken: 'mock-admin-token-14',
      csrfToken: 'mock-csrf-14',
      expiresInSeconds: 900,
      user: {
        id: '33333333-3333-4333-8333-333333333301',
        sessionId: '44444444-4444-4444-8444-444444444401',
        email: 'admin14@scenovix.local',
        phone: null,
        displayName: 'System Admin',
        firstName: 'System',
        lastName: 'Admin',
        status: 'ACTIVE',
        portal: 'ADMIN',
        roles: [RoleCode.SuperAdmin],
        permissions: [
          PermissionCode.AnalyticsViewGlobal,
          PermissionCode.AnalyticsViewRevenue,
          PermissionCode.ReportsExportGlobal,
          PermissionCode.SettingsView,
        ],
        emailVerifiedAt: new Date().toISOString(),
      },
    };

    await page.route('**/api/v1/auth/admin/refresh', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: adminAuth }),
      });
    });

    await page.route('**/api/v1/notifications/unread-count', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { unreadCount: 0 } }),
      });
    });

    await setupAnalyticsMocks(page, 'admin');

    await page.goto('/admin/analytics');

    await expect(page.getByRole('heading', { name: 'Company-Wide Analytics' })).toBeVisible();
    await expect(page.getByText('Financial Summary (BDT)')).toBeVisible();
    await expect(page.getByText('BDT 23300.00')).toBeVisible();

    await page.getByRole('button', { name: 'Last 30 Days' }).click();
    await page.getByRole('button', { name: 'Branches' }).click();
    await expect(page.getByRole('cell', { name: 'DHK-01 · Dhaka Gulshan Plex' })).toBeVisible();

    await page.getByRole('button', { name: 'Funnel' }).click();
    await expect(page.getByText('90.91%')).toBeVisible();

    await page.getByRole('button', { name: 'CSV' }).click();
    await expect(page.getByText(/Downloaded scenovix-/)).toBeVisible();
  });

  test('branch manager views branch-scoped /pos/analytics dashboard cleanly', async ({ page }) => {
    const empAuth = {
      accessToken: 'mock-mgr-token-14',
      csrfToken: 'mock-csrf-14',
      expiresInSeconds: 900,
      user: {
        id: '33333333-3333-4333-8333-333333333302',
        sessionId: '44444444-4444-4444-8444-444444444402',
        email: 'mgr14@scenovix.local',
        phone: null,
        displayName: 'Branch Manager',
        firstName: 'Branch',
        lastName: 'Manager',
        status: 'ACTIVE',
        portal: 'EMPLOYEE',
        roles: [RoleCode.BranchManager],
        permissions: [
          PermissionCode.PosDashboardView,
          PermissionCode.PosShiftsView,
          PermissionCode.PosReportsView,
          PermissionCode.AnalyticsViewBranch,
          PermissionCode.AnalyticsViewRevenue,
          PermissionCode.ReportsExportBranch,
        ],
        emailVerifiedAt: new Date().toISOString(),
      },
    };

    await page.route('**/api/v1/auth/employee/refresh', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: empAuth }),
      });
    });

    await page.route('**/api/v1/notifications/unread-count', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { unreadCount: 0 } }),
      });
    });

    await page.route('**/api/v1/pos/dashboard**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            branchId: BRANCH_ID,
            branchCode: 'DHK-01',
            branchName: 'Dhaka Gulshan Plex',
            branchCurrency: 'BDT',
            branchTimezone: 'Asia/Dhaka',
            todayGrossSales: '10000.00',
            todayTicketsSold: 24,
            openShiftCount: 1,
            upcomingShowtimesCount: 2,
          },
        }),
      });
    });

    await page.route('**/api/v1/pos/shifts/active**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { shift: null } }),
      });
    });

    await setupAnalyticsMocks(page, 'pos');

    await page.goto('/pos/analytics');

    await expect(
      page.getByRole('heading', { name: 'Branch Analytics & BI Reports' }),
    ).toBeVisible();
    await expect(page.getByText('BDT 24500.00')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Branches' })).toHaveCount(0);
  });
});
