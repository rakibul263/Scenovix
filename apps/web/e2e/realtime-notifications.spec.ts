import { expect, test } from '@playwright/test';
import {
  PermissionCode,
  type RealtimeObservabilitySnapshotDto,
  type RealtimeOutboxEventDto,
  RoleCode,
  type UserNotificationDto,
} from '@scenovix/shared';

const BRANCH_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
const BOOKING_ID = '77777777-7777-4777-8777-777777777701';
const NOTIF_1_ID = '99999999-9999-4999-8999-999999999901';
const NOTIF_2_ID = '99999999-9999-4999-8999-999999999902';

test.describe('Phase 13 Unified Realtime UI & Notification Center', () => {
  test.beforeEach(async ({ context }) => {
    await context.addCookies([
      {
        name: 'scenovix_csrf_token',
        value: 'mock-csrf-13',
        domain: 'localhost',
        path: '/',
      },
    ]);
  });

  test('customer notification bell shows unread count, opens popover, marks individual & all notifications read, and renders /account/notifications', async ({
    page,
  }) => {
    const notificationsState: UserNotificationDto[] = [
      {
        id: NOTIF_1_ID,
        userId: '11111111-1111-4111-8111-111111111101',
        channel: 'IN_APP',
        category: 'BOOKING',
        type: 'BOOKING_CONFIRMED',
        title: 'Booking confirmed: SCX-13-001',
        message: 'Your seats A1, A2 are confirmed for Realtime Horizon.',
        branchId: BRANCH_ID,
        relatedEntityType: 'BOOKING',
        relatedEntityId: BOOKING_ID,
        payload: { bookingId: BOOKING_ID },
        isRead: false,
        readAt: null,
        sentAt: new Date().toISOString(),
        deliveryStatus: 'DELIVERED',
        createdAt: new Date().toISOString(),
      },
      {
        id: NOTIF_2_ID,
        userId: '11111111-1111-4111-8111-111111111101',
        channel: 'IN_APP',
        category: 'TICKET',
        type: 'TICKET_ISSUED',
        title: 'Digital tickets ready',
        message: 'Present your QR pass at entrance gate 1.',
        branchId: BRANCH_ID,
        relatedEntityType: 'TICKET',
        relatedEntityId: '88888888-8888-4888-8888-888888888801',
        payload: { bookingId: BOOKING_ID },
        isRead: false,
        readAt: null,
        sentAt: new Date().toISOString(),
        deliveryStatus: 'DELIVERED',
        createdAt: new Date().toISOString(),
      },
    ];

    const customerAuth = {
      accessToken: 'mock-cust-token-13',
      csrfToken: 'mock-csrf-13',
      expiresInSeconds: 900,
      user: {
        id: '11111111-1111-4111-8111-111111111101',
        sessionId: '22222222-2222-4222-8222-222222222201',
        email: 'cust13@scenovix.local',
        phone: null,
        displayName: 'Amina Rahman',
        firstName: 'Amina',
        lastName: 'Rahman',
        avatarUrl: null,
        status: 'ACTIVE',
        portal: 'CUSTOMER',
        roles: [RoleCode.Customer],
        permissions: [PermissionCode.BookingView, PermissionCode.TicketView],
        emailVerifiedAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
      },
    };

    await page.route('**/api/v1/auth/customer/refresh', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: customerAuth }),
      });
    });

    await page.route('**/api/v1/customer/profile', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            id: customerAuth.user.id,
            email: customerAuth.user.email,
            phone: null,
            firstName: 'Amina',
            lastName: 'Rahman',
            displayName: 'Amina Rahman',
            preferredLanguage: 'en',
            emailVerifiedAt: customerAuth.user.emailVerifiedAt,
          },
        }),
      });
    });

    await page.route('**/api/v1/customer/bookings**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [],
            meta: { page: 1, limit: 10, totalItems: 0, totalPages: 1 },
          },
        }),
      });
    });

    await page.route('**/api/v1/notifications/unread-count', async (route) => {
      const unreadCount = notificationsState.filter((n) => !n.isRead).length;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { unreadCount } }),
      });
    });

    await page.route('**/api/v1/notifications/**/read', async (route) => {
      const url = route.request().url();
      const target = notificationsState.find((n) => url.includes(n.id));
      if (target) {
        target.isRead = true;
        target.readAt = new Date().toISOString();
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: target ?? notificationsState[0] }),
      });
    });

    await page.route('**/api/v1/notifications/read-all', async (route) => {
      let markedCount = 0;
      for (const item of notificationsState) {
        if (!item.isRead) {
          item.isRead = true;
          item.readAt = new Date().toISOString();
          markedCount += 1;
        }
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { markedCount } }),
      });
    });

    await page.route('**/api/v1/notifications**', async (route) => {
      const url = new URL(route.request().url());
      if (
        url.pathname.endsWith('/unread-count') ||
        url.pathname.endsWith('/read-all') ||
        url.pathname.endsWith('/read')
      ) {
        return route.fallback();
      }
      const unreadOnly = url.searchParams.get('unreadOnly') === 'true';
      const filtered = unreadOnly
        ? notificationsState.filter((n) => !n.isRead)
        : notificationsState;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: filtered,
            meta: { page: 1, limit: 15, totalItems: filtered.length, totalPages: 1 },
          },
        }),
      });
    });

    await page.goto('/account');

    const bell = page.getByTestId('notification-bell-button').first();
    await expect(bell).toBeVisible();
    await expect(page.getByTestId('notification-unread-badge').first()).toHaveText('2');

    await bell.click();
    await expect(page.getByTestId('notification-popover')).toBeVisible();
    await expect(page.getByText('Booking confirmed: SCX-13-001')).toBeVisible();

    await page.getByTestId(`notification-item-${NOTIF_1_ID}`).getByText('Mark read').click();
    await expect(page.getByTestId('notification-unread-badge').first()).toHaveText('1');

    await page.getByRole('link', { name: 'Open full notification center' }).click();
    await expect(page).toHaveURL(/\/account\/notifications/);
    await expect(page.getByRole('heading', { name: 'Notification Center' })).toBeVisible();

    await page.getByRole('button', { name: 'Mark All Read' }).click();
    await expect(page.getByTestId('notification-unread-badge')).toHaveCount(0);
  });

  test('super admin realtime health & outbox page displays connection telemetry and supports dead-letter retry', async ({
    page,
  }) => {
    const outboxRows: RealtimeOutboxEventDto[] = [
      {
        id: '55555555-5555-4555-8555-555555555501',
        eventType: 'booking.confirmed',
        schemaVersion: 1,
        aggregateType: 'BOOKING',
        aggregateId: BOOKING_ID,
        sequenceNumber: 1,
        branchId: BRANCH_ID,
        showtimeId: null,
        status: 'DEAD_LETTER',
        attempts: 5,
        maxAttempts: 5,
        nextAttemptAt: new Date().toISOString(),
        deliveredAt: null,
        failedAt: new Date().toISOString(),
        lastError: 'Simulated socket error',
        correlationId: null,
        createdAt: new Date().toISOString(),
      },
    ];

    const healthSnapshot: RealtimeObservabilitySnapshotDto = {
      connections: {
        totalActive: 7,
        customerSockets: 4,
        employeeSockets: 2,
        adminSockets: 1,
        totalReconnections: 2,
        connectionFailures: 0,
      },
      presence: {
        totalActiveSockets: 7,
        uniqueUsersOnline: 6,
        customerUsersOnline: 3,
        employeeUsersOnline: 2,
        adminUsersOnline: 1,
        activeScannerSockets: 1,
        branchStaffCounts: { [BRANCH_ID]: 2 },
        updatedAt: new Date().toISOString(),
      },
      outbox: {
        pendingCount: 0,
        processingCount: 0,
        deliveredCount: 42,
        failedCount: 0,
        deadLetterCount: 1,
        oldestPendingAgeSeconds: null,
        workerRunning: true,
      },
      redis: {
        configured: false,
        status: 'NOT_CONFIGURED',
        mode: 'single-instance',
        errorMessage: null,
      },
      notifications: {
        failedDeliveryCount: 0,
        emailTransportConfigured: false,
      },
    };

    const adminAuth = {
      accessToken: 'mock-admin-token-13',
      csrfToken: 'mock-admin-csrf-13',
      expiresInSeconds: 900,
      user: {
        id: '33333333-3333-4333-8333-333333333301',
        sessionId: '44444444-4444-4444-8444-444444444401',
        email: 'admin13@scenovix.local',
        phone: null,
        displayName: 'System Admin',
        firstName: 'System',
        lastName: 'Admin',
        avatarUrl: null,
        status: 'ACTIVE',
        portal: 'ADMIN',
        roles: [RoleCode.SuperAdmin],
        permissions: [PermissionCode.SettingsView, PermissionCode.SettingsManage],
        emailVerifiedAt: new Date().toISOString(),
        lastLoginAt: new Date().toISOString(),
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

    await page.route('**/api/v1/admin/realtime/health', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: healthSnapshot }),
      });
    });

    await page.route('**/api/v1/admin/realtime/outbox/*/retry', async (route) => {
      outboxRows[0]!.status = 'PENDING';
      outboxRows[0]!.attempts = 0;
      healthSnapshot.outbox.deadLetterCount = 0;
      healthSnapshot.outbox.pendingCount = 1;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { requeued: true, eventId: outboxRows[0]!.id },
        }),
      });
    });

    await page.route('**/api/v1/admin/realtime/outbox**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: outboxRows }),
      });
    });

    await page.goto('/admin/realtime');

    await expect(page.getByRole('heading', { name: 'Realtime & Event Outbox' })).toBeVisible();
    await expect(page.getByText('single-instance')).toBeVisible();
    await expect(page.getByText('booking.confirmed')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Retry' })).toBeVisible();

    await page.getByRole('button', { name: 'Retry' }).click();
    await expect(page.getByText('PENDING')).toBeVisible();
  });
});
