import { expect, test } from '@playwright/test';
import type {
  AdminCinemaSummaryDto,
  AdminScreenSummaryDto,
  ScreenLayoutWorkspaceDto,
  SeatCategoryDto,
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
    'cinema.create',
    'cinema.update',
    'screen.manage',
    'seating.view',
    'seating.manage',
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
const CAT_STD_ID = 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1';

test.describe('Phase 5 Cinema, Screen & Dynamic Seat Layout UI Flows', () => {
  test('supports creating cinemas, screens, custom seat categories, editing layouts in builder, publishing, and viewing interactive preview', async ({
    page,
  }) => {
    test.setTimeout(90_000);
    await page
      .context()
      .addCookies([{ name: 'scenovix_csrf_token', value: 'csrf', domain: 'localhost', path: '/' }]);

    let cinemasState: AdminCinemaSummaryDto[] = [];
    let screensState: AdminScreenSummaryDto[] = [];
    let categoriesState: SeatCategoryDto[] = [
      {
        id: CAT_STD_ID,
        code: 'STANDARD',
        name: 'Standard',
        categoryType: 'STANDARD',
        description: 'Regular seating',
        colorHex: '#64748b',
        basePriceMultiplier: '1.00',
        isAccessibleDefault: false,
        isSellable: true,
        isActive: true,
        displayOrder: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ];

    let workspaceState: ScreenLayoutWorkspaceDto = {
      screen: {
        id: SCREEN_ID,
        name: 'Screen 1 IMAX',
        code: 'SCR-01',
        screenNumber: 1,
        screenType: 'IMAX',
        customTypeLabel: null,
        orientation: 'CURVED',
        screenWidth: 18,
        screenHeight: 9,
        branchId: BRANCH_ID,
        branchName: 'Scenovix Banani',
        branchCode: 'SCX-BNN',
        cinemaId: CINEMA_ID,
        cinemaName: 'Cinema Hall Alpha',
        cinemaCode: 'HALL-A',
      },
      draftVersion: null,
      currentPublishedVersion: null,
      activeEditorVersion: {
        screen: {
          id: SCREEN_ID,
          name: 'Screen 1 IMAX',
          code: 'SCR-01',
          screenNumber: 1,
          screenType: 'IMAX',
          customTypeLabel: null,
          orientation: 'CURVED',
          screenWidth: 18,
          screenHeight: 9,
          branchId: BRANCH_ID,
          branchName: 'Scenovix Banani',
          branchCode: 'SCX-BNN',
          cinemaId: CINEMA_ID,
          cinemaName: 'Cinema Hall Alpha',
          cinemaCode: 'HALL-A',
        },
        version: {
          id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1',
          screenId: SCREEN_ID,
          versionNumber: 1,
          name: 'Screen 1 IMAX Layout v1',
          status: 'DRAFT',
          isCurrentPublished: false,
          sourceVersionId: null,
          lockVersion: 1,
          totalCapacity: 0,
          notes: null,
          createdBy: ADMIN_USER.id,
          publishedBy: null,
          publishedAt: null,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        },
        stageWidth: 120,
        stageDepth: 90,
        coordinateUnit: 'NORMALIZED',
        sections: [],
        elements: [],
        categories: categoriesState,
        capacitySummary: {
          totalSellableSeats: 0,
          totalPhysicalSeats: 0,
          activeSeats: 0,
          blockedSeats: 0,
          accessibleSeats: 0,
          nonSellableSeats: 0,
          aisleAndElementCount: 0,
          byCategory: [],
        },
      },
      versions: [],
      publicationHistory: [],
      categories: categoriesState,
      validation: {
        valid: false,
        errors: [
          {
            severity: 'error',
            code: 'LAYOUT_NO_SECTIONS',
            message: 'Add at least one section.',
            targetType: 'layout',
          },
        ],
        warnings: [],
        capacitySummary: {
          totalSellableSeats: 0,
          totalPhysicalSeats: 0,
          activeSeats: 0,
          blockedSeats: 0,
          accessibleSeats: 0,
          nonSellableSeats: 0,
          aisleAndElementCount: 0,
          byCategory: [],
        },
      },
    };

    await page.route('**/api/v1/auth/admin/refresh', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            accessToken: 'superadmin-jwt',
            expiresInSeconds: 600,
            csrfToken: 'csrf',
            user: ADMIN_USER,
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/branches/, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            items: [
              {
                id: BRANCH_ID,
                name: 'Scenovix Banani',
                code: 'SCX-BNN',
                slug: 'scenovix-banani',
                address: 'Road 11',
                city: 'Dhaka',
                country: 'Bangladesh',
                phone: null,
                email: null,
                timezone: 'Asia/Dhaka',
                currency: 'USD',
                status: 'ACTIVE',
                manager: null,
                employeeCount: 1,
                screenCount: screensState.length,
                createdAt: '2026-01-01T00:00:00.000Z',
                updatedAt: '2026-01-01T00:00:00.000Z',
              },
            ],
            meta: { page: 1, limit: 100, totalItems: 1, totalPages: 1 },
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/cinemas(\?|$|\/)/, async (route) => {
      const method = route.request().method();
      const url = route.request().url();
      if (method === 'POST') {
        const body = route.request().postDataJSON() as Record<string, string>;
        const created = {
          id: CINEMA_ID,
          branchId: body.branchId ?? BRANCH_ID,
          branchName: 'Scenovix Banani',
          branchCode: 'SCX-BNN',
          name: body.name ?? 'Cinema Hall Alpha',
          code: body.code ?? 'HALL-A',
          locationWithinBranch: body.locationWithinBranch || null,
          description: body.description || null,
          status: 'ACTIVE' as const,
          screenCount: 0,
          totalCapacity: 0,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
          screens: [],
        };
        cinemasState = [created];
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: created }),
        });
        return;
      }

      if (url.includes(CINEMA_ID)) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: { ...(cinemasState[0] ?? {}), screens: [] },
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
            items: cinemasState,
            meta: { page: 1, limit: 10, totalItems: cinemasState.length, totalPages: 1 },
          },
        }),
      });
    });

    await page.route(/\/api\/v1\/admin\/seat-categories/, async (route) => {
      if (route.request().method() === 'POST') {
        const body = route.request().postDataJSON() as Record<string, unknown>;
        const created: SeatCategoryDto = {
          id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd2',
          code: String(body.code ?? 'VIP_RECLINER'),
          name: String(body.name ?? 'VIP Recliner'),
          categoryType: 'RECLINER',
          description: null,
          colorHex: String(body.colorHex ?? '#d97706'),
          basePriceMultiplier: '1.80',
          isAccessibleDefault: false,
          isSellable: true,
          isActive: true,
          displayOrder: 1,
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        };
        categoriesState = [...categoriesState, created];
        workspaceState = { ...workspaceState, categories: categoriesState };
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: created }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: categoriesState }),
      });
    });

    await page.route(/\/api\/v1\/admin\/screens\/[^/]+\/layout/, async (route) => {
      const url = route.request().url();
      const method = route.request().method();

      if (url.endsWith('/draft') && method === 'PUT') {
        const body = route.request().postDataJSON() as {
          versionName?: string;
          stageWidth: number;
          stageDepth: number;
          sections: ScreenLayoutWorkspaceDto['activeEditorVersion']['sections'];
          elements: ScreenLayoutWorkspaceDto['activeEditorVersion']['elements'];
        };
        const sellable = body.sections.reduce(
          (acc, s) => acc + s.rows.reduce((ra, r) => ra + r.seats.length, 0),
          0,
        );
        const savedDraft: ScreenLayoutWorkspaceDto['activeEditorVersion'] = {
          ...workspaceState.activeEditorVersion,
          stageWidth: body.stageWidth,
          stageDepth: body.stageDepth,
          sections: body.sections,
          elements: body.elements,
          categories: categoriesState,
          version: {
            ...workspaceState.activeEditorVersion.version,
            name: body.versionName || 'Saved Draft v1',
            lockVersion: 2,
            totalCapacity: sellable,
          },
          capacitySummary: {
            totalSellableSeats: sellable,
            totalPhysicalSeats: sellable,
            activeSeats: sellable,
            blockedSeats: 0,
            accessibleSeats: 0,
            nonSellableSeats: 0,
            aisleAndElementCount: body.elements.length,
            byCategory: [
              {
                categoryId: CAT_STD_ID,
                code: 'STANDARD',
                name: 'Standard',
                colorHex: '#64748b',
                sellableCount: sellable,
                totalCount: sellable,
                accessibleCount: 0,
              },
            ],
          },
        };
        workspaceState = {
          ...workspaceState,
          draftVersion: savedDraft,
          activeEditorVersion: savedDraft,
          versions: [savedDraft.version],
          validation: {
            valid: sellable > 0,
            errors: [],
            warnings: [],
            capacitySummary: savedDraft.capacitySummary,
          },
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: workspaceState }),
        });
        return;
      }

      if (url.endsWith('/publish') && method === 'POST') {
        const publishedVer = {
          ...workspaceState.activeEditorVersion,
          version: {
            ...workspaceState.activeEditorVersion.version,
            status: 'PUBLISHED' as const,
            isCurrentPublished: true,
            publishedAt: '2026-11-30T00:00:00.000Z',
          },
        };
        workspaceState = {
          ...workspaceState,
          draftVersion: null,
          currentPublishedVersion: publishedVer,
          activeEditorVersion: publishedVer,
          versions: [publishedVer.version],
        };
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ success: true, data: workspaceState }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: workspaceState }),
      });
    });

    await page.route(
      /\/api\/v1\/admin\/screens(\?.*)?$|\/api\/v1\/admin\/screens\/[^/?]+$/,
      async (route) => {
        const method = route.request().method();
        const url = route.request().url();
        if (method === 'POST') {
          const body = route.request().postDataJSON() as Record<string, string>;
          const created = {
            id: SCREEN_ID,
            branchId: BRANCH_ID,
            branchName: 'Scenovix Banani',
            branchCode: 'SCX-BNN',
            cinemaId: CINEMA_ID,
            cinemaName: 'Cinema Hall Alpha',
            cinemaCode: 'HALL-A',
            name: body.name ?? 'Screen 1 IMAX',
            code: body.code ?? 'SCR-01',
            screenNumber: 1,
            screenType: 'IMAX' as const,
            customTypeLabel: null,
            description: null,
            orientation: 'CURVED' as const,
            screenWidth: '18.000',
            screenHeight: '9.000',
            defaultTurnaroundMinutes: 20,
            status: 'ACTIVE' as const,
            totalCapacity:
              workspaceState.currentPublishedVersion?.capacitySummary.totalSellableSeats ?? 0,
            publishedVersionNumber: workspaceState.currentPublishedVersion ? 1 : null,
            hasDraft: Boolean(workspaceState.draftVersion),
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
            capacitySummary: workspaceState.activeEditorVersion.capacitySummary,
            draftCapacitySummary: null,
            currentPublishedVersion: workspaceState.currentPublishedVersion?.version ?? null,
            currentDraftVersion: workspaceState.draftVersion?.version ?? null,
            showtimeCount: 0,
          };
          screensState = [created];
          await route.fulfill({
            status: 201,
            contentType: 'application/json',
            body: JSON.stringify({ success: true, data: created }),
          });
          return;
        }

        if (url.includes(SCREEN_ID)) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              success: true,
              data: {
                ...(screensState[0] ?? {}),
                capacitySummary: workspaceState.activeEditorVersion.capacitySummary,
                draftCapacitySummary: null,
                currentPublishedVersion: workspaceState.currentPublishedVersion?.version ?? null,
                currentDraftVersion: null,
                showtimeCount: 0,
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
              items: screensState,
              meta: { page: 1, limit: 10, totalItems: screensState.length, totalPages: 1 },
            },
          }),
        });
      },
    );

    // 1. Create Cinema
    await page.goto('/admin/cinemas/new');
    await page.getByLabel('Assigned Branch *').selectOption(BRANCH_ID);
    await page.getByLabel('Cinema Name *').fill('Cinema Hall Alpha');
    await page.getByLabel('Unique Cinema Code *').fill('HALL-A');
    await page.getByRole('button', { name: 'Create Cinema' }).click();
    await page.waitForURL(`**/admin/cinemas/${CINEMA_ID}`);
    await expect(page.getByRole('heading', { name: 'Cinema Hall Alpha' })).toBeVisible();

    // 2. Create Screen
    await page.goto('/admin/screens/new');
    await page.getByLabel('Branch *').selectOption(BRANCH_ID);
    await page.getByLabel('Cinema *').selectOption(CINEMA_ID);
    await page.getByLabel('Screen Name *').fill('Screen 1 IMAX');
    await page.getByLabel('Unique Screen Code *').fill('SCR-01');
    await page.getByRole('button', { name: 'Create Screen' }).click();
    await page.waitForURL(`**/admin/screens/${SCREEN_ID}`);
    await expect(page.getByRole('heading', { name: 'Screen 1 IMAX' })).toBeVisible();

    // 3. Create Custom Seat Category
    await page.goto('/admin/seat-categories');
    await page.getByRole('button', { name: 'New Category' }).click();
    await page.getByLabel('Category Name *').fill('VIP Recliner');
    await page.getByLabel('Category Code *').fill('VIP_RECLINER');
    await page.getByRole('button', { name: 'Save Category' }).click();
    await expect(page.getByRole('cell', { name: 'VIP_RECLINER' })).toBeVisible();

    // 4. Open Dynamic Layout Builder -> Load 3-Section Starter -> Edit Row via Properties Panel -> Save & Publish
    await page.goto(`/admin/screens/${SCREEN_ID}/layout-builder`);
    await expect(page.getByText('Layout Builder · Screen 1 IMAX')).toBeVisible();
    await page.getByRole('button', { name: '3-Section Starter' }).click();
    await expect(page.getByText('Ready to publish (64 sellable seats)')).toBeVisible();

    // Select first section and verify Property Panel updates
    await page.getByRole('button', { name: 'Select section Left Wing' }).click();
    await expect(page.getByLabel('Section Name')).toHaveValue('Left Wing');

    await page.getByRole('button', { name: 'Save Draft' }).click();
    await expect(page.getByText('Draft saved').first()).toBeVisible();

    await page.getByRole('button', { name: 'Publish Layout' }).click();
    await expect(page.getByText('CURRENT PUBLISHED').first()).toBeVisible();

    // 5. Open Interactive Layout Preview
    await page.goto(`/admin/screens/${SCREEN_ID}/layout-preview`);
    await expect(page.getByRole('heading', { name: /Layout Preview/ })).toBeVisible();
    await expect(page.getByText('Layout Snapshot v1')).toBeVisible();
  });
});
