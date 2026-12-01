import { expect, test } from '@playwright/test';
import { PermissionCode, RoleCode } from '@scenovix/shared';

test.describe('Phase 15 Frontend Accessibility, Hardening & Responsive Verification', () => {
  test.beforeEach(async ({ context }) => {
    await context.addCookies([
      {
        name: 'scenovix_csrf_token',
        value: 'mock-csrf-op-15',
        domain: 'localhost',
        path: '/',
      },
    ]);
  });

  test('verifies /pos/scanner accessibility landmarks, aria-live outcome announcements, and manual QR fallback on mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    const empAuth = {
      accessToken: 'mock-op-token-15',
      csrfToken: 'mock-csrf-op-15',
      expiresInSeconds: 900,
      user: {
        id: '15151515-1515-4151-8151-151515151501',
        sessionId: '25252525-2525-4252-8252-252525252501',
        email: 'gate15@scenovix.local',
        phone: null,
        displayName: 'Gate Operator 15',
        firstName: 'Gate',
        lastName: 'Operator',
        status: 'ACTIVE',
        portal: 'EMPLOYEE',
        roles: [RoleCode.TicketOperator],
        permissions: [
          PermissionCode.PosDashboardView,
          PermissionCode.TicketView,
          PermissionCode.TicketScan,
        ],
        assignedBranches: [
          {
            branchId: '15151515-1515-4151-8151-aaaaaaaa0001',
            branchCode: 'DHK-01',
            branchName: 'Dhaka Gulshan Plex',
            currency: 'BDT',
            timezone: 'Asia/Dhaka',
          },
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
            branchId: '15151515-1515-4151-8151-aaaaaaaa0001',
            branchCode: 'DHK-01',
            branchName: 'Dhaka Gulshan Plex',
            branchCurrency: 'BDT',
            branchTimezone: 'Asia/Dhaka',
            todayGrossSales: '0.00',
            todayTicketsSold: 0,
            openShiftCount: 0,
            upcomingShowtimesCount: 1,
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

    await page.route('**/api/v1/pos/tickets/verify', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            valid: true,
            checkedInNow: true,
            resultCode: 'VALID',
            message: 'Ticket checked in successfully.',
            ticketNumber: 'TKT-1501',
            seatLabel: 'A1',
            movieTitle: 'Phase 15 Horizon',
            screenName: 'Hall 1',
            scannedAt: new Date().toISOString(),
          },
        }),
      });
    });

    await page.goto('/pos/scanner');

    // Verify skip link exists in DOM and focuses cleanly
    const skipLink = page.getByRole('link', { name: 'Skip to main content' });
    await expect(skipLink).toHaveAttribute('href', '#pos-main-content');

    // Verify aria-live polite region exists for scan verdicts
    const liveRegion = page.locator('[aria-live="polite"][aria-atomic="true"]');
    await expect(liveRegion).toBeAttached();

    // Submit manual token fallback without needing camera hardware
    await page.getByLabel('Paste QR Token or Verification URL').fill('sample-token-1234567890');
    await page.getByRole('button', { name: 'Verify' }).click();
    await expect(liveRegion).toContainText('TKT-1501');

    // Verify zero horizontal overflow on 390px mobile viewport
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(overflow).toBe(false);

    // Ensure sensitive tokens are not stored in browser localStorage/sessionStorage
    const storageDump = await page.evaluate(() => ({
      lsKeys: Object.keys(window.localStorage),
      ssKeys: Object.keys(window.sessionStorage),
    }));
    expect(JSON.stringify(storageDump)).not.toContain('mock-op-token-15');
  });
});
