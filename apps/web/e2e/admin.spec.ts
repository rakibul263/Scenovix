import { expect, test } from '@playwright/test';
import {
  type AdminBranchSummaryDto,
  type AdminEmployeeSummaryDto,
  RoleCode,
} from '@scenovix/shared';

const ADMIN_USER = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'superadmin@scenovix.local',
  phone: null,
  status: 'ACTIVE',
  firstName: 'Root',
  lastName: 'Admin',
  displayName: 'Root Admin',
  fullName: 'Root Admin',
  preferredLanguage: 'en',
  emailVerifiedAt: '2026-01-01T00:00:00.000Z',
  roles: ['SUPER_ADMIN'],
  permissions: [
    'branch.view',
    'branch.create',
    'branch.update',
    'branch.manage',
    'employee.view',
    'employee.create',
    'employee.update',
    'employee.deactivate',
    'employee.assign_branch',
    'employee.assign_role',
    'report.view',
    'settings.view',
    'settings.manage',
  ],
  assignedBranches: [],
  sessionId: '22222222-2222-4222-8222-222222222222',
  portal: 'ADMIN',
};

test.describe('Phase 4 Super Admin Portal UI Flows', () => {
  test('redirects non-super-admin users away from /admin routes', async ({ page }) => {
    await page.context().addCookies([
      {
        name: 'scenovix_csrf_token',
        value: 'csrf',
        domain: 'localhost',
        path: '/',
      },
    ]);

    // Customer trying to visit /admin/branches
    await page.route('**/api/v1/auth/admin/refresh', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            accessToken: 'customer-token',
            expiresInSeconds: 600,
            csrfToken: 'csrf',
            user: {
              ...ADMIN_USER,
              roles: ['CUSTOMER'],
              permissions: ['booking.create'],
              portal: 'CUSTOMER',
            },
          },
        }),
      });
    });

    await page.goto('/admin/branches');
    await page.waitForURL('**/account');
  });

  test('navigates Super Admin portal, handles branch creation/filtering/editing, employee creation, RBAC roles, audit logs, and settings', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page.context().addCookies([
      {
        name: 'scenovix_csrf_token',
        value: 'csrf-token',
        domain: 'localhost',
        path: '/',
      },
    ]);

    let branchList: AdminBranchSummaryDto[] = [
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
        name: 'Scenovix Banani',
        code: 'SCX-BNN',
        slug: 'scenovix-banani',
        address: 'Road 11',
        city: 'Dhaka',
        country: 'Bangladesh',
        phone: '+8801711111111',
        email: 'banani@scenovix.local',
        timezone: 'Asia/Dhaka',
        currency: 'USD',
        status: 'ACTIVE',
        manager: null,
        employeeCount: 1,
        screenCount: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    let employeesList: AdminEmployeeSummaryDto[] = [
      {
        id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1',
        firstName: 'Karim',
        lastName: 'Cashier',
        fullName: 'Karim Cashier',
        email: 'karim@scenovix.local',
        phone: null,
        status: 'ACTIVE',
        roles: [RoleCode.Cashier],
        branches: [
          {
            branchId: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
            branchCode: 'SCX-BNN',
            branchName: 'Scenovix Banani',
            branchStatus: 'ACTIVE',
            employeeCode: 'POS-01',
            jobTitle: 'Cashier',
            employeeStatus: 'ACTIVE',
            assignedAt: '2026-01-01T00:00:00.000Z',
          },
        ],
        lastLoginAt: null,
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    await page.route('**/api/v1/auth/admin/refresh', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            accessToken: 'superadmin-jwt',
            expiresInSeconds: 600,
            csrfToken: 'csrf-token',
            user: ADMIN_USER,
          },
        }),
      });
    });

    await page.route('**/api/v1/admin/dashboard/overview', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            stats: {
              totalBranches: branchList.length,
              activeBranches: branchList.length,
              inactiveBranches: 0,
              archivedBranches: 0,
              totalEmployees: employeesList.length,
              activeEmployees: employeesList.length,
              totalScreens: 0,
              totalMovies: 0,
              totalShowtimes: 0,
              totalBookings: 0,
              totalTicketsSold: 0,
              totalRevenue: '0.00',
              currency: 'USD',
            },
            branchStatusDistribution: [
              { status: 'ACTIVE', count: branchList.length },
              { status: 'INACTIVE', count: 0 },
              { status: 'MAINTENANCE', count: 0 },
              { status: 'ARCHIVED', count: 0 },
            ],
            recentBranches: branchList,
            recentEmployees: employeesList,
            recentActivities: [],
            systemHealth: {
              apiStatus: 'healthy',
              databaseConnected: true,
              checkedAt: '2026-11-29T12:00:00.000Z',
            },
          },
        }),
      });
    });

    await page.route('**/api/v1/admin/dashboard/branch-performance', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: branchList.map((b) => ({
            branchId: b.id,
            branchName: b.name,
            branchCode: b.code,
            city: b.city,
            status: b.status,
            employeeCount: b.employeeCount,
            screenCount: 0,
            showtimeCount: 0,
            bookingCount: 0,
            revenue: '0.00',
            currency: 'USD',
          })),
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/branches(\?|$|\/)/, async (route) => {
      const url = route.request().url();
      const method = route.request().method();

      if (method === 'POST') {
        const body = route.request().postDataJSON() as Record<string, string>;
        const created = {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2',
          name: body.name ?? '',
          code: body.code ?? '',
          slug: body.slug ?? '',
          description: body.description || null,
          logoUrl: null,
          area: body.area || null,
          stateDivision: null,
          postalCode: null,
          alternativePhone: null,
          website: null,
          latitude: null,
          longitude: null,
          openingTime: '09:00:00',
          closingTime: '23:30:00',
          operatingDays: ['MON', 'TUE'],
          archivedAt: null,
          cinemaCount: 0,
          showtimeCount: 0,
          bookingCount: 0,
          employees: [],
          address: body.address ?? '',
          city: body.city ?? '',
          country: body.country ?? 'Bangladesh',
          phone: null,
          email: null,
          timezone: body.timezone ?? 'Asia/Dhaka',
          currency: body.currency ?? 'USD',
          status: 'ACTIVE' as const,
          manager: null,
          employeeCount: 0,
          screenCount: 0,
          createdAt: '2026-11-29T12:00:00.000Z',
          updatedAt: '2026-11-29T12:00:00.000Z',
        };
        branchList = [...branchList, created];
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: created }),
        });
        return;
      }

      if (url.includes('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2')) {
        const branch = branchList.find((b) => b.id === 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2')!;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              ...branch,
              description: null,
              logoUrl: null,
              area: null,
              stateDivision: null,
              postalCode: null,
              alternativePhone: null,
              website: null,
              latitude: null,
              longitude: null,
              openingTime: '09:00:00',
              closingTime: '23:30:00',
              operatingDays: ['MON'],
              archivedAt: null,
              cinemaCount: 0,
              showtimeCount: 0,
              bookingCount: 0,
              employees: [],
            },
          }),
        });
        return;
      }

      const searchParam = new URL(url).searchParams.get('search')?.toLowerCase() ?? '';
      const filtered = branchList.filter(
        (b) =>
          !searchParam ||
          b.name.toLowerCase().includes(searchParam) ||
          b.code.toLowerCase().includes(searchParam),
      );
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: filtered,
            meta: { page: 1, limit: 10, totalItems: filtered.length, totalPages: 1 },
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/employees(\?|$|\/)/, async (route) => {
      const method = route.request().method();
      if (method === 'POST') {
        const body = route.request().postDataJSON() as Record<string, string>;
        const created = {
          id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2',
          firstName: body.fullName ?? '',
          lastName: '-',
          fullName: body.fullName ?? '',
          displayName: body.fullName ?? '',
          email: body.email ?? '',
          phone: null,
          status: 'PENDING_VERIFICATION' as const,
          roles: [(body.roleCode as RoleCode) ?? RoleCode.Cashier],
          branches: [
            {
              branchId: body.branchId ?? 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1',
              branchCode: 'SCX-BNN',
              branchName: 'Scenovix Banani',
              branchStatus: 'ACTIVE' as const,
              employeeCode: body.employeeCode ?? 'POS-777',
              jobTitle: body.jobTitle || null,
              employeeStatus: 'ACTIVE' as const,
              assignedAt: '2026-11-29T12:00:00.000Z',
            },
          ],
          emailVerifiedAt: null,
          lastLoginAt: null,
          deactivatedAt: null,
          createdAt: '2026-11-29T12:00:00.000Z',
          updatedAt: '2026-11-29T12:00:00.000Z',
          recentActivities: [],
          pendingInvitation: {
            expiresAt: '2026-12-02T12:00:00.000Z',
            createdAt: '2026-11-29T12:00:00.000Z',
          },
        };
        employeesList = [...employeesList, created];
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: created }),
        });
        return;
      }

      if (route.request().url().includes('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2')) {
        const emp = employeesList[1]!;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              ...emp,
              displayName: emp.fullName,
              emailVerifiedAt: null,
              deactivatedAt: null,
              updatedAt: emp.createdAt,
              recentActivities: [],
              pendingInvitation: {
                expiresAt: '2026-12-02T12:00:00.000Z',
                createdAt: '2026-11-29T12:00:00.000Z',
              },
            },
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: employeesList,
            meta: { page: 1, limit: 10, totalItems: employeesList.length, totalPages: 1 },
          },
        }),
      });
    });

    await page.route('**/api/v1/admin/roles', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: [
            {
              id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
              code: 'SUPER_ADMIN',
              name: 'Super Admin',
              description: 'System governance',
              isSystem: true,
              isBranchScoped: false,
              assignedCount: 1,
              permissionCount: 30,
            },
          ],
        }),
      });
    });

    await page.route('**/api/v1/admin/audit-logs*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { items: [], meta: { page: 1, limit: 20, totalItems: 0, totalPages: 0 } },
        }),
      });
    });

    await page.route('**/api/v1/admin/settings', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            general: {
              platformName: 'Scenovix',
              platformLogoUrl: '',
              defaultTimezone: 'Asia/Dhaka',
              defaultCurrency: 'USD',
              defaultLanguage: 'en',
            },
            regional: {
              country: 'Bangladesh',
              dateFormat: 'YYYY-MM-DD',
              timeFormat: '24h',
              currencyDisplayFormat: '$0,0.00',
            },
            platform: {
              maintenanceMode: false,
              customerRegistrationEnabled: true,
              defaultHoldDurationSeconds: 300,
              maxSeatsPerBooking: 10,
            },
            notifications: {
              emailEnabled: true,
              providerConfigured: false,
              providerStatus: 'NOT_CONFIGURED',
              bookingConfirmationEnabled: true,
              employeeInviteEnabled: true,
            },
            updatedAt: null,
          },
        }),
      });
    });

    // 1. Dashboard Overview
    await page.goto('/admin/dashboard');
    await expect(page.getByRole('heading', { name: 'Global Control Center' })).toBeVisible();
    await expect(page.getByText('Scenovix Banani').first()).toBeVisible();

    // 2. Branch List + Empty Search State + Create Branch Form
    await page.goto('/admin/branches');
    await expect(page.getByText('SCX-BNN')).toBeVisible();
    await page.getByLabel('Search branches').fill('nonexistent-branch');
    await expect(page.getByText('No matching branches found')).toBeVisible();

    await page.goto('/admin/branches/new');
    await page.getByLabel('Branch Name *').fill('Scenovix Dhanmondi');
    await page.getByLabel('Branch Code *').fill('SCX-DMD');
    await page.getByLabel('City *').fill('Dhaka');
    await page.getByLabel('Full Street Address *').fill('Satmasjid Road, Dhanmondi');
    await page.getByRole('button', { name: 'Create Branch' }).click();
    await page.waitForURL('**/admin/branches/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2');
    await expect(page.getByRole('heading', { name: 'Scenovix Dhanmondi' })).toBeVisible();

    // 3. Employee Creation Form
    await page.goto('/admin/employees/new');
    await page.getByLabel('Full Name *').fill('Nabila Cashier');
    await page.getByLabel('Work Email *').fill('nabila@scenovix.local');
    await page.getByLabel('Employee ID *').fill('POS-777');
    await page.getByLabel('Assigned Branch *').selectOption('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1');
    await page.getByRole('button', { name: 'Create Employee & Issue Invite' }).click();
    await page.waitForURL('**/admin/employees/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2');
    await expect(page.getByText('Pending Onboarding Invitation')).toBeVisible();

    // 4. Roles, Activity Logs, and Settings
    await page.goto('/admin/roles');
    await expect(page.getByText('SUPER_ADMIN').first()).toBeVisible();

    await page.goto('/admin/activity-logs');
    await expect(page.getByText('No activity logs found')).toBeVisible();

    await page.goto('/admin/settings');
    await expect(page.getByText('SMTP: NOT_CONFIGURED')).toBeVisible();
  });
});
