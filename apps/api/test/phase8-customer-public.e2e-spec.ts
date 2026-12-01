import { randomUUID } from 'node:crypto';

import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  branchEmployees,
  branches,
  cinemas,
  movieBranches,
  movies,
  permissions,
  rolePermissions,
  roles,
  type ScenovixDatabase,
  screenLayoutVersions,
  screens,
  seatCategories,
  seatingSections,
  seatRows,
  seats,
  showtimes,
  userCredentials,
  userProfiles,
  userRoles,
  users,
} from '@scenovix/database';
import { createPgliteTestInstance, type PgliteTestInstance } from '@scenovix/database/testing';
import { PermissionCode, RoleCode } from '@scenovix/shared';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import type { AppConfiguration } from '../src/config/app.config';
import { DatabaseService } from '../src/database/database.service';
import { PasswordService } from '../src/modules/auth/password.service';

describe('Phase 8 Customer Website Public Discovery, Timezones & Account APIs (e2e)', () => {
  let app: INestApplication<App>;
  let pgTest: PgliteTestInstance;
  let db: ScenovixDatabase;

  let customer1Token: string;
  let cashierToken: string;
  let adminToken: string;

  let branchNycId: string;
  let branchDhkId: string;
  let futureShowtimeId: string;
  let expiredShowtimeId: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.ENABLE_HOLD_WORKER_IN_TEST = 'false';
    process.env.JWT_ACCESS_SECRET = 'phase8-e2e-access-secret-minimum-32-chars';
    process.env.JWT_REFRESH_SECRET = 'phase8-e2e-refresh-secret-minimum-32-chars';
    process.env.CORS_ORIGIN = 'http://localhost:3000';

    pgTest = await createPgliteTestInstance();
    db = pgTest.db;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(DatabaseService)
      .useValue({
        getClient: () => db,
        checkHealth: async () => true,
        onModuleDestroy: async () => undefined,
      })
      .compile();

    app = moduleFixture.createNestApplication();
    const configService = app.get(ConfigService);
    const appCfg = configService.getOrThrow<AppConfiguration>('app');

    app.use(cookieParser());
    app.setGlobalPrefix(appCfg.apiPrefix);
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    const passwordService = app.get(PasswordService);
    const adminHash = await passwordService.hash('AdminStrong!123');
    const staffHash = await passwordService.hash('StaffStrong!123');
    const custHash = await passwordService.hash('CustStrong!123');

    const permCodes = Object.values(PermissionCode);
    await db
      .insert(permissions)
      .values(
        permCodes.map((code) => {
          const [resource = 'system', action = 'manage'] = code.split('.');
          return { code, resource, action, description: `Permission ${code}` };
        }),
      )
      .onConflictDoNothing({ target: permissions.code });

    await db
      .insert(roles)
      .values([
        { code: RoleCode.SuperAdmin, name: 'Super Admin', isSystem: true, isBranchScoped: false },
        { code: RoleCode.Cashier, name: 'Cashier', isSystem: true, isBranchScoped: true },
        { code: RoleCode.Customer, name: 'Customer', isSystem: true, isBranchScoped: false },
      ])
      .onConflictDoNothing({ target: roles.code });

    const allRoles = await db.select().from(roles);
    const roleMap = new Map(allRoles.map((r) => [r.code, r.id]));
    const allPerms = await db.select().from(permissions);
    const permMap = new Map(allPerms.map((p) => [p.code, p.id]));

    await db
      .insert(rolePermissions)
      .values(
        allPerms.map((p) => ({ roleId: roleMap.get(RoleCode.SuperAdmin)!, permissionId: p.id })),
      );
    await db.insert(rolePermissions).values([
      {
        roleId: roleMap.get(RoleCode.Cashier)!,
        permissionId: permMap.get(PermissionCode.SeatingView)!,
      },
      {
        roleId: roleMap.get(RoleCode.Customer)!,
        permissionId: permMap.get(PermissionCode.BookingCreate)!,
      },
      {
        roleId: roleMap.get(RoleCode.Customer)!,
        permissionId: permMap.get(PermissionCode.SeatingView)!,
      },
    ]);

    const insertedBranches = await db
      .insert(branches)
      .values([
        {
          name: 'Manhattan Cinema Center',
          code: 'NYC-P8',
          slug: 'manhattan-cinema-center',
          address: '200 Broadway',
          area: 'Midtown',
          city: 'New York',
          country: 'US',
          openingTime: '09:00:00',
          closingTime: '23:30:00',
          timezone: 'America/New_York',
          currency: 'USD',
          status: 'ACTIVE',
        },
        {
          name: 'Dhaka Gulshan Plex',
          code: 'DHK-P8',
          slug: 'dhaka-gulshan-plex',
          address: '45 Gulshan Ave',
          area: 'Gulshan 2',
          city: 'Dhaka',
          country: 'BD',
          openingTime: '10:00:00',
          closingTime: '23:59:00',
          timezone: 'Asia/Dhaka',
          currency: 'BDT',
          status: 'ACTIVE',
        },
        {
          name: 'Closed Maintenance Branch',
          code: 'CLS-P8',
          slug: 'closed-maintenance-branch',
          address: '99 Old Depot',
          city: 'Austin',
          country: 'US',
          openingTime: '10:00:00',
          closingTime: '22:00:00',
          timezone: 'America/Chicago',
          currency: 'USD',
          status: 'INACTIVE',
        },
      ])
      .returning();

    branchNycId = insertedBranches[0]!.id;
    branchDhkId = insertedBranches[1]!.id;

    const [cat] = await db
      .insert(seatCategories)
      .values({
        code: 'STANDARD',
        name: 'Standard',
        categoryType: 'STANDARD',
        colorHex: '#64748b',
        basePriceMultiplier: '1.00',
        isSellable: true,
        isActive: true,
        displayOrder: 0,
      })
      .returning();

    const [cinemaNyc] = await db
      .insert(cinemas)
      .values({ branchId: branchNycId, name: 'Manhattan Hall 1', code: 'MAN-1', status: 'ACTIVE' })
      .returning();

    const [screenNyc] = await db
      .insert(screens)
      .values({
        branchId: branchNycId,
        cinemaId: cinemaNyc!.id,
        name: 'Screen 1 IMAX',
        code: 'SCR-NYC-1',
        screenNumber: 1,
        screenType: 'IMAX',
        orientation: 'FRONT_CENTER',
        screenWidth: '20.000',
        screenHeight: '11.000',
        screenPositionConfig: { centerX: 50, centerY: 0, centerZ: 3, tiltDegrees: 5 },
        defaultTurnaroundMinutes: 20,
        status: 'ACTIVE',
      })
      .returning();

    const [lv] = await db
      .insert(screenLayoutVersions)
      .values({
        screenId: screenNyc!.id,
        versionNumber: 1,
        name: 'Layout v1',
        status: 'PUBLISHED',
        isCurrentPublished: true,
        totalCapacity: 2,
        coordinateUnit: 'NORMALIZED',
        stageWidth: '100.000',
        stageDepth: '100.000',
        layoutConfig: {
          coordinateSystem: 'NORMALIZED_TOP_LEFT',
          viewerEyeHeight: 1.15,
          rowTierRise: 0.35,
          screenElevationZ: 2.0,
        },
        publishedAt: new Date(),
      })
      .returning();

    const [sec] = await db
      .insert(seatingSections)
      .values({
        layoutVersionId: lv!.id,
        name: 'Center',
        sectionCode: 'C',
        sectionType: 'CENTER',
        displayOrder: 0,
        xPosition: '10.0000',
        yPosition: '15.0000',
        width: '60.0000',
        height: '40.0000',
      })
      .returning();

    const [row] = await db
      .insert(seatRows)
      .values({
        layoutVersionId: lv!.id,
        sectionId: sec!.id,
        rowLabel: 'A',
        rowOrder: 0,
        xPosition: '12.0000',
        yPosition: '20.0000',
        elevationZ: '0.5000',
        seatSpacing: '2.5000',
      })
      .returning();

    await db.insert(seats).values(
      [1, 2].map((num) => ({
        layoutVersionId: lv!.id,
        sectionId: sec!.id,
        rowId: row!.id,
        seatNumber: num,
        seatLabel: `C-A${num}`,
        categoryId: cat!.id,
        xPosition: String(12 + num * 4),
        yPosition: '20.0000',
        zPosition: '0.5000',
        isSellable: true,
        status: 'ACTIVE' as const,
      })),
    );

    const insertedMovies = await db
      .insert(movies)
      .values([
        {
          title: 'Aurora Horizon',
          slug: 'aurora-horizon',
          description: 'Published sci-fi feature.',
          durationMinutes: 132,
          releaseDate: '2026-11-20',
          ageRating: 'PG-13',
          language: 'English',
          status: 'NOW_SHOWING',
        },
        {
          title: 'Winter Encore',
          slug: 'winter-encore',
          description: 'Upcoming holiday release.',
          durationMinutes: 118,
          releaseDate: '2026-12-25',
          ageRating: 'PG',
          language: 'English',
          status: 'COMING_SOON',
        },
        {
          title: 'Secret Unreleased Film',
          slug: 'secret-unreleased-film',
          description: 'Must stay hidden from public endpoints.',
          durationMinutes: 95,
          language: 'English',
          status: 'DRAFT',
        },
      ])
      .returning();

    const auroraId = insertedMovies[0]!.id;
    const secretDraftId = insertedMovies[2]!.id;

    await db.insert(movieBranches).values([
      { movieId: auroraId, branchId: branchNycId, isAvailable: true, branchStatus: 'PUBLISHED' },
      { movieId: auroraId, branchId: branchDhkId, isAvailable: true, branchStatus: 'PUBLISHED' },
      {
        movieId: secretDraftId,
        branchId: branchNycId,
        isAvailable: true,
        branchStatus: 'PUBLISHED',
      },
    ]);

    const now = Date.now();
    const insertedShowtimes = await db
      .insert(showtimes)
      .values([
        {
          movieId: auroraId,
          branchId: branchNycId,
          screenId: screenNyc!.id,
          layoutVersionId: lv!.id,
          startTime: new Date(now + 24 * 3_600_000),
          endTime: new Date(now + 26.5 * 3_600_000),
          turnaroundEndsAt: new Date(now + 27 * 3_600_000),
          turnaroundMinutes: 20,
          language: 'English',
          basePrice: '18.00',
          pricingCurrency: 'USD',
          status: 'PUBLISHED',
          publishedAt: new Date(now),
        },
        {
          // Expired past showtime -> MUST NOT appear in public listings or detail endpoint
          movieId: auroraId,
          branchId: branchNycId,
          screenId: screenNyc!.id,
          layoutVersionId: lv!.id,
          startTime: new Date(now - 5 * 3_600_000),
          endTime: new Date(now - 2.5 * 3_600_000),
          turnaroundEndsAt: new Date(now - 2 * 3_600_000),
          turnaroundMinutes: 20,
          language: 'English',
          basePrice: '18.00',
          pricingCurrency: 'USD',
          status: 'PUBLISHED',
          publishedAt: new Date(now - 10 * 3_600_000),
        },
      ])
      .returning();

    futureShowtimeId = insertedShowtimes[0]!.id;
    expiredShowtimeId = insertedShowtimes[1]!.id;

    async function createUser(opts: {
      email: string;
      phone?: string;
      hash: string;
      roleCode: RoleCode;
      branchId?: string;
    }) {
      const id = randomUUID();
      await db.insert(users).values({
        id,
        email: opts.email,
        phone: opts.phone ?? null,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      });
      await db.insert(userProfiles).values({
        userId: id,
        firstName: 'Test',
        lastName: opts.roleCode,
        displayName: `Test ${opts.roleCode}`,
      });
      await db.insert(userCredentials).values({ userId: id, passwordHash: opts.hash });
      await db.insert(userRoles).values({
        userId: id,
        roleId: roleMap.get(opts.roleCode)!,
        branchId: opts.branchId ?? null,
      });
      if (opts.branchId) {
        await db.insert(branchEmployees).values({
          userId: id,
          branchId: opts.branchId,
          employeeCode: `EMP-${id.slice(0, 6)}`,
          employeeStatus: 'ACTIVE',
        });
      }
      return id;
    }

    await createUser({
      email: 'admin-p8@scenovix.test',
      hash: adminHash,
      roleCode: RoleCode.SuperAdmin,
    });
    await createUser({
      email: 'cashier-p8@scenovix.test',
      hash: staffHash,
      roleCode: RoleCode.Cashier,
      branchId: branchNycId,
    });
    await createUser({
      email: 'cust1-p8@scenovix.test',
      phone: '+15551110001',
      hash: custHash,
      roleCode: RoleCode.Customer,
    });
    await createUser({
      email: 'cust2-p8@scenovix.test',
      phone: '+15551110002',
      hash: custHash,
      roleCode: RoleCode.Customer,
    });

    const login = async (path: string, identifier: string, password: string) => {
      const res = await request(app.getHttpServer())
        .post(path)
        .send({ identifier, password })
        .expect(200);
      return res.body.data.accessToken as string;
    };

    adminToken = await login(
      '/api/v1/auth/admin/login',
      'admin-p8@scenovix.test',
      'AdminStrong!123',
    );
    cashierToken = await login(
      '/api/v1/auth/employee/login',
      'cashier-p8@scenovix.test',
      'StaffStrong!123',
    );
    customer1Token = await login(
      '/api/v1/auth/customer/login',
      'cust1-p8@scenovix.test',
      'CustStrong!123',
    );
  }, 45_000);

  afterAll(async () => {
    await app.close();
    await pgTest.close();
  });

  it('returns active public branches with venue/screen counts, hides inactive branches, and serves branch detail by slug', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/public/branches').expect(200);
    const list = res.body.data as Array<{
      slug: string;
      cinemaCount: number;
      screenCount: number;
      timezone: string;
    }>;

    expect(
      list.some(
        (b) => b.slug === 'manhattan-cinema-center' && b.cinemaCount === 1 && b.screenCount === 1,
      ),
    ).toBe(true);
    expect(list.some((b) => b.slug === 'dhaka-gulshan-plex' && b.timezone === 'Asia/Dhaka')).toBe(
      true,
    );
    expect(list.some((b) => b.slug === 'closed-maintenance-branch')).toBe(false);

    const detail = await request(app.getHttpServer())
      .get('/api/v1/public/branches/manhattan-cinema-center')
      .expect(200);
    expect(detail.body.data.cinemas).toHaveLength(1);
    expect(detail.body.data.movies.map((m: { slug: string }) => m.slug)).toEqual([
      'aurora-horizon',
    ]);
    expect(detail.body.data.showtimes).toHaveLength(1);
    expect(detail.body.data.showtimes[0].id).toBe(futureShowtimeId);
    expect(detail.body.data.showtimes[0].branchTimezone).toBe('America/New_York');

    await request(app.getHttpServer())
      .get('/api/v1/public/branches/closed-maintenance-branch')
      .expect(404);
  });

  it('filters out expired showtimes & draft movies, initializes live seat counts, and validates single-showtime detail', async () => {
    const moviesRes = await request(app.getHttpServer())
      .get('/api/v1/public/movies?sort=title_asc')
      .expect(200);
    const slugs = moviesRes.body.data.items.map((m: { slug: string }) => m.slug);
    expect(slugs).toEqual(['aurora-horizon', 'winter-encore']);
    expect(slugs).not.toContain('secret-unreleased-film');

    // Initialize inventory on futureShowtimeId and verify live seat count reflects in /public/showtimes/:id
    await request(app.getHttpServer())
      .post(`/api/v1/admin/showtimes/${futureShowtimeId}/inventory/initialize`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const showtimeDetail = await request(app.getHttpServer())
      .get(`/api/v1/public/showtimes/${futureShowtimeId}`)
      .expect(200);
    expect(showtimeDetail.body.data.availability).toMatchObject({
      inventoryInitialized: true,
      totalSeats: 2,
      availableSeats: 2,
      bookable: true,
    });

    // Expired showtime returns 404 on /public/showtimes/:id
    await request(app.getHttpServer())
      .get(`/api/v1/public/showtimes/${expiredShowtimeId}`)
      .expect(404);
  });

  it('enforces customer-only self-service profile updates, password changes, and strict portal privilege boundaries', async () => {
    // Non-customer portals must be rejected from customer account endpoints
    await request(app.getHttpServer())
      .get('/api/v1/customer/account/profile')
      .set('Authorization', `Bearer ${cashierToken}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/customer/account/profile')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(403);

    // Customer cannot access admin/POS routes
    await request(app.getHttpServer())
      .get('/api/v1/admin/branches')
      .set('Authorization', `Bearer ${customer1Token}`)
      .expect(403);

    // Profile read & update
    const profileRes = await request(app.getHttpServer())
      .get('/api/v1/customer/account/profile')
      .set('Authorization', `Bearer ${customer1Token}`)
      .expect(200);
    expect(profileRes.body.data.email).toBe('cust1-p8@scenovix.test');

    // Duplicate phone belonging to cust2 rejected
    await request(app.getHttpServer())
      .patch('/api/v1/customer/account/profile')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        firstName: 'Updated',
        lastName: 'Customer',
        displayName: 'Updated Customer',
        phone: '+15551110002',
      })
      .expect(409);

    const updatedRes = await request(app.getHttpServer())
      .patch('/api/v1/customer/account/profile')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        firstName: 'Alice',
        lastName: 'Viewer',
        displayName: 'Alice Viewer',
        phone: '+15551110099',
        preferredLanguage: 'en',
      })
      .expect(200);
    expect(updatedRes.body.data.displayName).toBe('Alice Viewer');

    // Change password: wrong current password rejected with 401
    await request(app.getHttpServer())
      .post('/api/v1/customer/account/change-password')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        currentPassword: 'WrongPassword!1',
        newPassword: 'NewStrong!456',
        confirmNewPassword: 'NewStrong!456',
      })
      .expect(401);

    // Valid password change updates hash & keeps current session functional
    await request(app.getHttpServer())
      .post('/api/v1/customer/account/change-password')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({
        currentPassword: 'CustStrong!123',
        newPassword: 'NewStrong!456',
        confirmNewPassword: 'NewStrong!456',
      })
      .expect(200);

    // New password authenticates cleanly
    await request(app.getHttpServer())
      .post('/api/v1/auth/customer/login')
      .send({ identifier: 'cust1-p8@scenovix.test', password: 'NewStrong!456' })
      .expect(200);
  });
});
