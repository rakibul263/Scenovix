import { randomUUID } from 'node:crypto';

import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  and,
  auditLogs,
  bookings,
  branchEmployees,
  branches,
  cinemas,
  desc,
  eq,
  movies,
  permissions,
  rolePermissions,
  roles,
  type ScenovixDatabase,
  screenLayoutVersions,
  screens,
  seatCategories,
  seatHolds,
  seatingSections,
  seatRows,
  seats,
  showtimes,
  showtimeSeats,
  userCredentials,
  userProfiles,
  userRoles,
  users,
} from '@scenovix/database';
import { createPgliteTestInstance, type PgliteTestInstance } from '@scenovix/database/testing';
import {
  InventoryErrorCode,
  PermissionCode,
  type RealtimeSeatUpdatePayloadDto,
  RoleCode,
  type ShowtimeSeatMapResponseDto,
} from '@scenovix/shared';
import cookieParser from 'cookie-parser';
import { io, type Socket as ClientSocket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import type { AppConfiguration } from '../src/config/app.config';
import { DatabaseService } from '../src/database/database.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { HoldExpirationService } from '../src/modules/inventory/hold-expiration.service';
import { SeatLockingService } from '../src/modules/inventory/seat-locking.service';

function waitForSocketEvent<T>(
  socket: ClientSocket,
  eventName: string,
  timeoutMs = 5000,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for socket event "${eventName}" after ${timeoutMs}ms`));
    }, timeoutMs);

    const handler = (payload: T) => {
      clearTimeout(timer);
      resolve(payload);
    };

    socket.once(eventName, handler);
  });
}

function waitForSocketConnect(socket: ClientSocket, timeoutMs = 5000): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    if (socket.connected) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for socket connection after ${timeoutMs}ms`));
    }, timeoutMs);

    socket.once('connect', () => {
      clearTimeout(timer);
      resolve();
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

describe('Phase 7 Centralized Seat Inventory, Atomic Holds, Concurrency & Socket.IO Realtime (e2e)', () => {
  let app: INestApplication<App>;
  let baseUrl: string;
  let pgTest: PgliteTestInstance;
  let db: ScenovixDatabase;
  let holdExpirationService: HoldExpirationService;
  let seatLockingService: SeatLockingService;

  let superAdminAccessToken: string;
  let branch1ManagerAccessToken: string;
  let branch1CashierAccessToken: string;
  let branch2CashierAccessToken: string;
  let customer1AccessToken: string;
  let customer2AccessToken: string;

  let customer1UserId: string;
  let customer2UserId: string;

  let branch1Id: string;
  let branch2Id: string;
  let screen1Id: string;
  let v1LayoutId: string;
  let v2LayoutId: string;
  let draftLayoutId: string;
  let v1SellableSeatIds: string[];
  let v1NonSellableSeatId: string;
  let v2SellableSeatIds: string[];

  let movieId: string;
  let publishedShowtimeId: string;
  let secondShowtimeId: string;
  let draftShowtimeId: string;

  const openSockets: ClientSocket[] = [];

  function trackSocket(socket: ClientSocket): ClientSocket {
    openSockets.push(socket);
    return socket;
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.ENABLE_HOLD_WORKER_IN_TEST = 'false';
    process.env.JWT_ACCESS_SECRET = 'phase7-e2e-access-secret-minimum-32-chars';
    process.env.JWT_REFRESH_SECRET = 'phase7-e2e-refresh-secret-minimum-32-chars';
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

    // Bind ephemeral localhost port so real Socket.IO WebSocket connections work.
    await app.listen(0);
    baseUrl = await app.getUrl();

    holdExpirationService = app.get(HoldExpirationService);
    seatLockingService = app.get(SeatLockingService);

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
          return {
            code,
            resource,
            action,
            description: `Permission ${code}`,
          };
        }),
      )
      .onConflictDoNothing({ target: permissions.code });

    await db
      .insert(roles)
      .values([
        { code: RoleCode.SuperAdmin, name: 'Super Admin', isSystem: true, isBranchScoped: false },
        {
          code: RoleCode.BranchManager,
          name: 'Branch Manager',
          isSystem: true,
          isBranchScoped: true,
        },
        { code: RoleCode.Cashier, name: 'Cashier', isSystem: true, isBranchScoped: true },
        { code: RoleCode.Customer, name: 'Customer', isSystem: true, isBranchScoped: false },
      ])
      .onConflictDoNothing({ target: roles.code });

    const allRoles = await db.select().from(roles);
    const roleMap = new Map(allRoles.map((r) => [r.code, r.id]));
    const allPerms = await db.select().from(permissions);
    const permMap = new Map(allPerms.map((p) => [p.code, p.id]));

    await db.insert(rolePermissions).values(
      allPerms.map((p) => ({
        roleId: roleMap.get(RoleCode.SuperAdmin)!,
        permissionId: p.id,
      })),
    );

    const managerPermCodes = [
      PermissionCode.BranchView,
      PermissionCode.CinemaView,
      PermissionCode.MovieView,
      PermissionCode.ShowtimeCreate,
      PermissionCode.ShowtimeUpdate,
      PermissionCode.ShowtimeManage,
      PermissionCode.SeatingView,
      PermissionCode.SeatingManage,
      PermissionCode.TicketSell,
    ];
    await db.insert(rolePermissions).values(
      managerPermCodes.map((code) => ({
        roleId: roleMap.get(RoleCode.BranchManager)!,
        permissionId: permMap.get(code)!,
      })),
    );

    const cashierPermCodes = [
      PermissionCode.CinemaView,
      PermissionCode.MovieView,
      PermissionCode.SeatingView,
      PermissionCode.TicketSell,
    ];
    await db.insert(rolePermissions).values(
      cashierPermCodes.map((code) => ({
        roleId: roleMap.get(RoleCode.Cashier)!,
        permissionId: permMap.get(code)!,
      })),
    );

    const customerPermCodes = [
      PermissionCode.MovieView,
      PermissionCode.CinemaView,
      PermissionCode.SeatingView,
      PermissionCode.BookingCreate,
    ];
    await db.insert(rolePermissions).values(
      customerPermCodes.map((code) => ({
        roleId: roleMap.get(RoleCode.Customer)!,
        permissionId: permMap.get(code)!,
      })),
    );

    const insertedBranches = await db
      .insert(branches)
      .values([
        {
          name: 'Manhattan Cinema Center',
          code: 'NYC-P7',
          slug: 'manhattan-p7',
          address: '200 Broadway',
          city: 'New York',
          country: 'US',
          openingTime: '09:00:00',
          closingTime: '23:59:00',
          timezone: 'America/New_York',
          currency: 'USD',
          status: 'ACTIVE',
        },
        {
          name: 'Dhaka Gulshan Annex',
          code: 'DHK-P7',
          slug: 'dhaka-p7',
          address: '45 Gulshan Ave',
          city: 'Dhaka',
          country: 'BD',
          openingTime: '10:00:00',
          closingTime: '23:30:00',
          timezone: 'Asia/Dhaka',
          currency: 'BDT',
          status: 'ACTIVE',
        },
      ])
      .returning();

    branch1Id = insertedBranches[0]!.id;
    branch2Id = insertedBranches[1]!.id;

    const insertedCategories = await db
      .insert(seatCategories)
      .values([
        {
          code: 'STANDARD',
          name: 'Standard',
          categoryType: 'STANDARD',
          colorHex: '#64748b',
          basePriceMultiplier: '1.00',
          isSellable: true,
          isActive: true,
          displayOrder: 0,
        },
        {
          code: 'VIP',
          name: 'VIP Recliner',
          categoryType: 'VIP',
          colorHex: '#f59e0b',
          basePriceMultiplier: '1.50',
          isSellable: true,
          isActive: true,
          displayOrder: 1,
        },
        {
          code: 'COMPANION_HOLD',
          name: 'Non-Sellable Companion Space',
          categoryType: 'WHEELCHAIR_SPACE',
          colorHex: '#38bdf8',
          basePriceMultiplier: '1.00',
          isSellable: false,
          isActive: true,
          displayOrder: 2,
        },
      ])
      .returning();

    const standardCatId = insertedCategories[0]!.id;
    const vipCatId = insertedCategories[1]!.id;
    const nonSellableCatId = insertedCategories[2]!.id;

    const [cinema1] = await db
      .insert(cinemas)
      .values({
        branchId: branch1Id,
        name: 'Hall 1 Midtown',
        code: 'MID-1',
        status: 'ACTIVE',
      })
      .returning();

    const [screen1] = await db
      .insert(screens)
      .values({
        branchId: branch1Id,
        cinemaId: cinema1!.id,
        name: 'Screen 1 IMAX',
        code: 'SCR-P7-1',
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

    screen1Id = screen1!.id;

    // Layout v1 (historical PUBLISHED layout with 4 sellable seats + 1 non-sellable seat)
    const [lv1] = await db
      .insert(screenLayoutVersions)
      .values({
        screenId: screen1Id,
        versionNumber: 1,
        name: 'Layout v1 Historical',
        status: 'PUBLISHED',
        isCurrentPublished: false,
        totalCapacity: 4,
        coordinateUnit: 'NORMALIZED',
        stageWidth: '100.000',
        stageDepth: '100.000',
        layoutConfig: {
          coordinateSystem: 'NORMALIZED_TOP_LEFT',
          viewerEyeHeight: 1.15,
          rowTierRise: 0.35,
          screenElevationZ: 2.0,
        },
        publishedAt: new Date(Date.now() - 86_400_000),
      })
      .returning();
    v1LayoutId = lv1!.id;

    const [sec1] = await db
      .insert(seatingSections)
      .values({
        layoutVersionId: v1LayoutId,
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

    const [row1] = await db
      .insert(seatRows)
      .values({
        layoutVersionId: v1LayoutId,
        sectionId: sec1!.id,
        rowLabel: 'A',
        rowOrder: 0,
        xPosition: '12.0000',
        yPosition: '20.0000',
        elevationZ: '0.5000',
        seatSpacing: '2.5000',
      })
      .returning();

    const insertedV1Seats = await db
      .insert(seats)
      .values([
        ...[1, 2, 3, 4].map((num) => ({
          layoutVersionId: v1LayoutId,
          sectionId: sec1!.id,
          rowId: row1!.id,
          seatNumber: num,
          seatLabel: `C-A${num}`,
          categoryId: num === 4 ? vipCatId : standardCatId,
          xPosition: String(12 + num * 4),
          yPosition: '20.0000',
          zPosition: '0.5000',
          isSellable: true,
          status: 'ACTIVE' as const,
        })),
        {
          layoutVersionId: v1LayoutId,
          sectionId: sec1!.id,
          rowId: row1!.id,
          seatNumber: 5,
          seatLabel: 'C-A5-GAP',
          categoryId: nonSellableCatId,
          xPosition: '36.0000',
          yPosition: '20.0000',
          zPosition: '0.5000',
          isSellable: false,
          status: 'ACTIVE' as const,
        },
      ])
      .returning();

    v1SellableSeatIds = insertedV1Seats.slice(0, 4).map((s) => s.id);
    v1NonSellableSeatId = insertedV1Seats[4]!.id;

    // Layout v2 (newer current PUBLISHED layout with 6 sellable seats)
    const [lv2] = await db
      .insert(screenLayoutVersions)
      .values({
        screenId: screen1Id,
        versionNumber: 2,
        name: 'Layout v2 Current',
        status: 'PUBLISHED',
        isCurrentPublished: true,
        totalCapacity: 6,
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
    v2LayoutId = lv2!.id;

    const [sec2] = await db
      .insert(seatingSections)
      .values({
        layoutVersionId: v2LayoutId,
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

    const [row2] = await db
      .insert(seatRows)
      .values({
        layoutVersionId: v2LayoutId,
        sectionId: sec2!.id,
        rowLabel: 'B',
        rowOrder: 0,
        xPosition: '12.0000',
        yPosition: '25.0000',
        elevationZ: '0.7000',
        seatSpacing: '2.5000',
      })
      .returning();

    const insertedV2Seats = await db
      .insert(seats)
      .values(
        [1, 2, 3, 4, 5, 6].map((num) => ({
          layoutVersionId: v2LayoutId,
          sectionId: sec2!.id,
          rowId: row2!.id,
          seatNumber: num,
          seatLabel: `C-B${num}`,
          categoryId: standardCatId,
          xPosition: String(12 + num * 4),
          yPosition: '25.0000',
          zPosition: '0.7000',
          isSellable: true,
          status: 'ACTIVE' as const,
        })),
      )
      .returning();
    v2SellableSeatIds = insertedV2Seats.map((s) => s.id);

    // Draft Layout v3
    const [lv3] = await db
      .insert(screenLayoutVersions)
      .values({
        screenId: screen1Id,
        versionNumber: 3,
        name: 'Layout v3 Draft',
        status: 'DRAFT',
        isCurrentPublished: false,
        totalCapacity: 0,
        coordinateUnit: 'NORMALIZED',
        stageWidth: '100.000',
        stageDepth: '100.000',
        layoutConfig: {
          coordinateSystem: 'NORMALIZED_TOP_LEFT',
          viewerEyeHeight: 1.15,
          rowTierRise: 0.35,
          screenElevationZ: 2.0,
        },
      })
      .returning();
    draftLayoutId = lv3!.id;

    // Seed Movie & Showtimes
    const [movie] = await db
      .insert(movies)
      .values({
        title: 'Inception: Inventory Test',
        slug: 'inception-inventory-test',
        description: 'Concurrency & inventory verification movie.',
        durationMinutes: 148,
        releaseDate: '2026-11-01',
        ageRating: 'PG-13',
        language: 'English',
        status: 'NOW_SHOWING',
      })
      .returning();
    movieId = movie!.id;

    const now = Date.now();
    const insertedShowtimes = await db
      .insert(showtimes)
      .values([
        {
          branchId: branch1Id,
          screenId: screen1Id,
          layoutVersionId: v1LayoutId, // Explicitly pinned to historical Layout v1!
          movieId,
          startTime: new Date(now + 4 * 3_600_000),
          endTime: new Date(now + 6.5 * 3_600_000),
          turnaroundEndsAt: new Date(now + 6.85 * 3_600_000),
          turnaroundMinutes: 20,
          language: 'English',
          basePrice: '20.00',
          pricingCurrency: 'USD',
          status: 'PUBLISHED',
          publishedAt: new Date(now),
          inventoryVersion: 0,
        },
        {
          branchId: branch1Id,
          screenId: screen1Id,
          layoutVersionId: v2LayoutId,
          movieId,
          startTime: new Date(now + 8 * 3_600_000),
          endTime: new Date(now + 10.5 * 3_600_000),
          turnaroundEndsAt: new Date(now + 10.85 * 3_600_000),
          turnaroundMinutes: 20,
          language: 'English',
          basePrice: '22.00',
          pricingCurrency: 'USD',
          status: 'PUBLISHED',
          publishedAt: new Date(now),
          inventoryVersion: 0,
        },
        {
          branchId: branch1Id,
          screenId: screen1Id,
          layoutVersionId: draftLayoutId,
          movieId,
          startTime: new Date(now + 12 * 3_600_000),
          endTime: new Date(now + 14.5 * 3_600_000),
          turnaroundEndsAt: new Date(now + 14.85 * 3_600_000),
          turnaroundMinutes: 20,
          language: 'English',
          basePrice: '20.00',
          pricingCurrency: 'USD',
          status: 'DRAFT',
          inventoryVersion: 0,
        },
      ])
      .returning();

    publishedShowtimeId = insertedShowtimes[0]!.id;
    secondShowtimeId = insertedShowtimes[1]!.id;
    draftShowtimeId = insertedShowtimes[2]!.id;

    async function createUserAccount(opts: {
      email: string;
      passwordHash: string;
      roleCode: RoleCode;
      branchId?: string;
    }) {
      const id = randomUUID();
      await db.insert(users).values({
        id,
        email: opts.email,
        status: 'ACTIVE',
        emailVerifiedAt: new Date(),
      });
      await db.insert(userProfiles).values({
        userId: id,
        firstName: opts.roleCode,
        lastName: 'User',
        displayName: opts.email,
      });
      await db.insert(userCredentials).values({
        userId: id,
        passwordHash: opts.passwordHash,
      });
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

    await createUserAccount({
      email: 'superadmin-p7@scenovix.test',
      passwordHash: adminHash,
      roleCode: RoleCode.SuperAdmin,
    });
    await createUserAccount({
      email: 'manager-b1-p7@scenovix.test',
      passwordHash: staffHash,
      roleCode: RoleCode.BranchManager,
      branchId: branch1Id,
    });
    await createUserAccount({
      email: 'cashier-b1-p7@scenovix.test',
      passwordHash: staffHash,
      roleCode: RoleCode.Cashier,
      branchId: branch1Id,
    });
    await createUserAccount({
      email: 'cashier-b2-p7@scenovix.test',
      passwordHash: staffHash,
      roleCode: RoleCode.Cashier,
      branchId: branch2Id,
    });
    customer1UserId = await createUserAccount({
      email: 'cust1-p7@scenovix.test',
      passwordHash: custHash,
      roleCode: RoleCode.Customer,
    });
    customer2UserId = await createUserAccount({
      email: 'cust2-p7@scenovix.test',
      passwordHash: custHash,
      roleCode: RoleCode.Customer,
    });

    const login = async (path: string, identifier: string, password: string) => {
      const res = await request(app.getHttpServer())
        .post(path)
        .send({ identifier, password })
        .expect(200);
      return res.body.data.accessToken as string;
    };

    superAdminAccessToken = await login(
      '/api/v1/auth/admin/login',
      'superadmin-p7@scenovix.test',
      'AdminStrong!123',
    );
    branch1ManagerAccessToken = await login(
      '/api/v1/auth/employee/login',
      'manager-b1-p7@scenovix.test',
      'StaffStrong!123',
    );
    branch1CashierAccessToken = await login(
      '/api/v1/auth/employee/login',
      'cashier-b1-p7@scenovix.test',
      'StaffStrong!123',
    );
    branch2CashierAccessToken = await login(
      '/api/v1/auth/employee/login',
      'cashier-b2-p7@scenovix.test',
      'StaffStrong!123',
    );
    customer1AccessToken = await login(
      '/api/v1/auth/customer/login',
      'cust1-p7@scenovix.test',
      'CustStrong!123',
    );
    customer2AccessToken = await login(
      '/api/v1/auth/customer/login',
      'cust2-p7@scenovix.test',
      'CustStrong!123',
    );
  }, 45_000);

  afterAll(async () => {
    for (const sock of openSockets) {
      sock.disconnect();
    }
    await app.close();
    await pgTest.close();
  });

  it('1. initializes showtime inventory from historical pinned layoutVersionId, excludes non-sellable seats, and is idempotent', async () => {
    // Reject initialization on draft layout
    await request(app.getHttpServer())
      .post(`/api/v1/admin/showtimes/${draftShowtimeId}/inventory/initialize`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(400);

    // Public read on DRAFT showtime must be rejected
    await request(app.getHttpServer())
      .get(`/api/v1/public/showtimes/${draftShowtimeId}/seats`)
      .expect(404);

    // First initialization on publishedShowtimeId (pinned to v1 with 4 sellable seats + 1 non-sellable gap)
    const initRes1 = await request(app.getHttpServer())
      .post(`/api/v1/admin/showtimes/${publishedShowtimeId}/inventory/initialize`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);

    expect(initRes1.body.data).toMatchObject({
      showtimeId: publishedShowtimeId,
      layoutVersionId: v1LayoutId,
      totalInventorySeats: 4,
      initializedCount: 4,
      alreadyPresentCount: 0,
      excludedNonSellableCount: 1,
    });

    // Idempotent second call must create 0 duplicate records
    const initRes2 = await request(app.getHttpServer())
      .post(`/api/v1/admin/showtimes/${publishedShowtimeId}/inventory/initialize`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);

    expect(initRes2.body.data).toMatchObject({
      showtimeId: publishedShowtimeId,
      layoutVersionId: v1LayoutId,
      totalInventorySeats: 4,
      initializedCount: 0,
      alreadyPresentCount: 4,
    });

    // Verify public seat map returns exact v1 seats & computed pricing (VIP 1.5x of $20 = 30.00) plus Phase 9 geometry/limits
    const publicMapRes = await request(app.getHttpServer())
      .get(`/api/v1/public/showtimes/${publishedShowtimeId}/seats`)
      .expect(200);

    const mapData = publicMapRes.body.data as ShowtimeSeatMapResponseDto;
    expect(mapData.showtime.layoutVersionId).toBe(v1LayoutId);
    expect(mapData.showtime.screenWidth).toBe(20);
    expect(mapData.showtime.screenHeight).toBe(11);
    expect(mapData.showtime.maxSeatsPerBooking).toBeGreaterThanOrEqual(1);
    expect(mapData.showtime.holdDurationSeconds).toBeGreaterThanOrEqual(60);
    expect(mapData.summary).toMatchObject({
      totalSeats: 4,
      availableSeats: 4,
      heldSeats: 0,
      soldSeats: 0,
      blockedSeats: 0,
    });

    const returnedSeatIds = mapData.sections.flatMap((s) =>
      s.rows.flatMap((r) => r.seats.map((seat) => seat.seatId)),
    );
    expect(returnedSeatIds).toHaveLength(4);
    expect(returnedSeatIds).not.toContain(v1NonSellableSeatId);
    const vipSeat = mapData.sections[0]!.rows[0]!.seats.find(
      (s) => s.seatId === v1SellableSeatIds[3],
    );
    expect(vipSeat?.price).toBe('30.00');

    // Second showtime uses v2 layout (6 seats) independently without interfering with showtime 1
    const initSecondRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/showtimes/${secondShowtimeId}/inventory/initialize`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);
    expect(initSecondRes.body.data.totalInventorySeats).toBe(6);
    expect(v2SellableSeatIds).toHaveLength(6);
  });

  it('2. supports atomic customer multi-seat holds, rejects partial conflicts, enforces ownership & extension limits, and hides raw holdToken from DB & logs', async () => {
    const [seat1, seat2, seat3] = v1SellableSeatIds as [string, string, string];

    const holdRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .send({ seatIds: [seat1, seat2] })
      .expect(201);

    const hold = holdRes.body.data;
    expect(hold.holdGroupId).toBeDefined();
    expect(hold.holdToken).toBeTruthy();
    expect(hold.seats).toHaveLength(2);
    expect(hold.extensionCount).toBe(0);

    // Raw holdToken MUST NOT be stored in seat_holds or audit_logs
    const dbHolds = await db
      .select()
      .from(seatHolds)
      .where(eq(seatHolds.holdGroupId, hold.holdGroupId));
    expect(dbHolds).toHaveLength(2);
    for (const row of dbHolds) {
      expect(row.tokenHash).not.toBe(hold.holdToken);
      expect(row.tokenHash).toHaveLength(64);
    }

    const latestAudit = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(10);
    expect(JSON.stringify(latestAudit)).not.toContain(hold.holdToken);

    // Customer 2 tries atomic hold [seat3, seat2] -> must reject completely & NOT hold seat3!
    const partialConflictRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer2AccessToken}`)
      .send({ seatIds: [seat3, seat2] })
      .expect(409);
    expect(partialConflictRes.body.error).toBe(InventoryErrorCode.SeatAlreadyHeld);

    const [seat3Inv] = await db
      .select()
      .from(showtimeSeats)
      .where(
        and(eq(showtimeSeats.showtimeId, publishedShowtimeId), eq(showtimeSeats.seatId, seat3)),
      )
      .limit(1);
    expect(seat3Inv?.status).toBe('AVAILABLE');

    // Ownership checks: Customer 2 cannot view, extend, or release Customer 1's hold
    const c1CurrentHold = await request(app.getHttpServer())
      .get(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds/current`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .expect(200);
    expect(c1CurrentHold.body.data.holdGroupId).toBe(hold.holdGroupId);

    const c2CurrentHold = await request(app.getHttpServer())
      .get(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds/current`)
      .set('Authorization', `Bearer ${customer2AccessToken}`)
      .expect(200);
    expect(c2CurrentHold.body.data).toBeNull();

    await request(app.getHttpServer())
      .get(`/api/v1/customer/holds/${hold.holdGroupId}`)
      .set('Authorization', `Bearer ${customer2AccessToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/customer/holds/${hold.holdGroupId}/extend`)
      .set('Authorization', `Bearer ${customer2AccessToken}`)
      .send({})
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/v1/customer/holds/${hold.holdGroupId}`)
      .set('Authorization', `Bearer ${customer2AccessToken}`)
      .expect(403);

    // Customer 1 extends up to maxHoldExtensions (default 2), 3rd must fail
    const ext1 = await request(app.getHttpServer())
      .post(`/api/v1/customer/holds/${hold.holdGroupId}/extend`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .send({})
      .expect(200);
    expect(ext1.body.data.extensionCount).toBe(1);

    const ext2 = await request(app.getHttpServer())
      .post(`/api/v1/customer/holds/${hold.holdGroupId}/extend`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .send({})
      .expect(200);
    expect(ext2.body.data.extensionCount).toBe(2);

    const ext3 = await request(app.getHttpServer())
      .post(`/api/v1/customer/holds/${hold.holdGroupId}/extend`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .send({})
      .expect(409);
    expect(ext3.body.error).toBe(InventoryErrorCode.HoldExtensionLimitReached);

    // Customer 1 releases hold cleanly
    const relRes = await request(app.getHttpServer())
      .delete(`/api/v1/customer/holds/${hold.holdGroupId}`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .expect(200);
    expect(relRes.body.data.releasedHoldIds).toHaveLength(2);

    // Hold on secondShowtimeId for seat v2[0] does not touch publishedShowtimeId
    const secondShowtimeHold = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${secondShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .send({ seatIds: [v2SellableSeatIds[0]] })
      .expect(201);
    await request(app.getHttpServer())
      .delete(`/api/v1/customer/holds/${secondShowtimeHold.body.data.holdGroupId}`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .expect(200);
  });

  it('3. prevents double-booking under concurrent single-seat, opposing-order multi-seat, and 5-way burst contention', async () => {
    const [seat1, seat2, seat3] = v1SellableSeatIds as [string, string, string];

    // Simultaneous 2 customers requesting exact same single seat
    const [resA, resB] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
        .set('Authorization', `Bearer ${customer1AccessToken}`)
        .send({ seatIds: [seat1] }),
      request(app.getHttpServer())
        .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
        .set('Authorization', `Bearer ${customer2AccessToken}`)
        .send({ seatIds: [seat1] }),
    ]);

    expect([resA.status, resB.status].sort((a, b) => a - b)).toEqual([201, 409]);
    const winnerHoldId = (resA.status === 201 ? resA : resB).body.data.holdGroupId as string;

    // Only 1 active hold row exists for seat1 in PostgreSQL
    const activeHoldsForSeat1 = await db
      .select()
      .from(seatHolds)
      .where(
        and(
          eq(seatHolds.showtimeId, publishedShowtimeId),
          eq(seatHolds.seatId, seat1),
          eq(seatHolds.status, 'ACTIVE'),
        ),
      );
    expect(activeHoldsForSeat1).toHaveLength(1);

    // Release seat1
    await request(app.getHttpServer())
      .delete(`/api/v1/customer/holds/${winnerHoldId}`)
      .set(
        'Authorization',
        `Bearer ${resA.status === 201 ? customer1AccessToken : customer2AccessToken}`,
      )
      .expect(200);

    // Concurrent opposing-order multi-seat holds: [seat1, seat2, seat3] vs [seat3, seat2, seat1]
    const [opp1, opp2] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
        .set('Authorization', `Bearer ${customer1AccessToken}`)
        .send({ seatIds: [seat1, seat2, seat3] }),
      request(app.getHttpServer())
        .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
        .set('Authorization', `Bearer ${customer2AccessToken}`)
        .send({ seatIds: [seat3, seat2, seat1] }),
    ]);

    expect([opp1.status, opp2.status].sort((a, b) => a - b)).toEqual([201, 409]);
    const oppWinner = opp1.status === 201 ? opp1 : opp2;
    const oppWinnerToken = opp1.status === 201 ? customer1AccessToken : customer2AccessToken;

    await request(app.getHttpServer())
      .delete(`/api/v1/customer/holds/${oppWinner.body.data.holdGroupId}`)
      .set('Authorization', `Bearer ${oppWinnerToken}`)
      .expect(200);

    // 5-way parallel burst contention for [seat1, seat2]
    const burstTokens = [1, 2, 3, 4, 5].map((i) =>
      i % 2 === 0 ? customer1AccessToken : customer2AccessToken,
    );
    const burstResponses = await Promise.all(
      burstTokens.map((token) =>
        request(app.getHttpServer())
          .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
          .set('Authorization', `Bearer ${token}`)
          .send({ seatIds: [seat1, seat2] }),
      ),
    );

    const winnerIdx = burstResponses.findIndex((r) => r.status === 201);
    const created = burstResponses.filter((r) => r.status === 201);
    const conflicts = burstResponses.filter((r) => r.status === 409);
    expect(created).toHaveLength(1);
    expect(conflicts).toHaveLength(4);

    // Cleanup winner
    await request(app.getHttpServer())
      .delete(`/api/v1/customer/holds/${created[0]!.body.data.holdGroupId}`)
      .set('Authorization', `Bearer ${burstTokens[winnerIdx]!}`)
      .expect(200);
  });

  it('4. shares single inventory between Online and POS and enforces POS branch access restrictions', async () => {
    const [seat1] = v1SellableSeatIds as [string];

    // Branch 2 cashier MUST NOT access or hold Branch 1 showtime inventory
    await request(app.getHttpServer())
      .get(`/api/v1/pos/showtimes/${publishedShowtimeId}/seats`)
      .set('Authorization', `Bearer ${branch2CashierAccessToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/pos/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${branch2CashierAccessToken}`)
      .send({ seatIds: [seat1] })
      .expect(403);

    // Customer holds seat1 online -> POS cashier sees seat1 HELD and gets 409
    const custHold = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .send({ seatIds: [seat1] })
      .expect(201);

    const posMapWhileOnlineHeld = await request(app.getHttpServer())
      .get(`/api/v1/pos/showtimes/${publishedShowtimeId}/seats`)
      .set('Authorization', `Bearer ${branch1CashierAccessToken}`)
      .expect(200);
    const posSeat1 = (
      posMapWhileOnlineHeld.body.data as ShowtimeSeatMapResponseDto
    ).sections[0]!.rows[0]!.seats.find((s) => s.seatId === seat1);
    expect(posSeat1?.state).toBe('HELD');

    await request(app.getHttpServer())
      .post(`/api/v1/pos/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${branch1CashierAccessToken}`)
      .send({ seatIds: [seat1] })
      .expect(409);

    // Customer releases -> POS cashier immediately holds -> Online customer gets 409
    await request(app.getHttpServer())
      .delete(`/api/v1/customer/holds/${custHold.body.data.holdGroupId}`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .expect(200);

    const posHold = await request(app.getHttpServer())
      .post(`/api/v1/pos/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${branch1CashierAccessToken}`)
      .send({ seatIds: [seat1] })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer2AccessToken}`)
      .send({ seatIds: [seat1] })
      .expect(409);

    // Release POS hold
    await request(app.getHttpServer())
      .delete(`/api/v1/pos/holds/${posHold.body.data.holdGroupId}`)
      .set('Authorization', `Bearer ${branch1CashierAccessToken}`)
      .expect(200);

    // Concurrent POS terminals competing on same seat
    const [pos1, pos2] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/pos/showtimes/${publishedShowtimeId}/holds`)
        .set('Authorization', `Bearer ${branch1CashierAccessToken}`)
        .send({ seatIds: [seat1] }),
      request(app.getHttpServer())
        .post(`/api/v1/pos/showtimes/${publishedShowtimeId}/holds`)
        .set('Authorization', `Bearer ${branch1ManagerAccessToken}`)
        .send({ seatIds: [seat1] }),
    ]);
    expect([pos1.status, pos2.status].sort((a, b) => a - b)).toEqual([201, 409]);

    const posWinner = pos1.status === 201 ? pos1 : pos2;
    const posWinnerToken =
      pos1.status === 201 ? branch1CashierAccessToken : branch1ManagerAccessToken;
    await request(app.getHttpServer())
      .delete(`/api/v1/pos/holds/${posWinner.body.data.holdGroupId}`)
      .set('Authorization', `Bearer ${posWinnerToken}`)
      .expect(200);
  });

  it('5. reclaims overdue holds inline, runs worker expiration without harming active holds, and guards SOLD seats immutably', async () => {
    const [seat1, seat2, seat3] = v1SellableSeatIds as [string, string, string];

    // Hold [seat1, seat2] by customer1 then backdate expires_at WITHOUT calling expiration worker
    const expiredCandidateRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .send({ seatIds: [seat1, seat2] })
      .expect(201);
    const expiredGroupId = expiredCandidateRes.body.data.holdGroupId as string;

    // Create another valid unexpired hold on seat3
    const validHoldRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer2AccessToken}`)
      .send({ seatIds: [seat3] })
      .expect(201);
    const validGroupId = validHoldRes.body.data.holdGroupId as string;

    // Backdate customer1's hold in DB to 10 minutes ago (created 15 minutes ago to satisfy expires_at > created_at)
    await db
      .update(seatHolds)
      .set({
        createdAt: new Date(Date.now() - 900_000),
        expiresAt: new Date(Date.now() - 600_000),
      })
      .where(eq(seatHolds.holdGroupId, expiredGroupId));

    // Public availability projection immediately reflects seat1 & seat2 as AVAILABLE
    const publicMapWithStaleHold = await request(app.getHttpServer())
      .get(`/api/v1/public/showtimes/${publishedShowtimeId}/seats`)
      .expect(200);
    const seat1View = (
      publicMapWithStaleHold.body.data as ShowtimeSeatMapResponseDto
    ).sections[0]!.rows[0]!.seats.find((s) => s.seatId === seat1);
    expect(seat1View?.state).toBe('AVAILABLE');

    // Customer 2 acquires seat1 BEFORE worker runs -> inline reclamation reclaims expired hold & releases seat2!
    const reclaimedRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer2AccessToken}`)
      .send({ seatIds: [seat1] })
      .expect(201);
    const reclaimedGroupId = reclaimedRes.body.data.holdGroupId as string;

    const oldHoldRows = await db
      .select()
      .from(seatHolds)
      .where(eq(seatHolds.holdGroupId, expiredGroupId));
    const seat1OldHold = oldHoldRows.find((r) => r.seatId === seat1);
    expect(seat1OldHold?.status).toBe('EXPIRED');
    expect(seat1OldHold?.releasedAt).not.toBeNull();

    // Run worker expiration: overdue sibling seat2 is cleaned up (1 hold), while active unexpired holds (validGroupId on seat3 & reclaimedGroupId on seat1) MUST NOT expire
    const workerCleanup = await holdExpirationService.expireOverdueHolds(100);
    expect(workerCleanup.expiredHoldCount).toBe(1);
    expect(workerCleanup.restoredSeatCount).toBe(1);

    const activeUnexpiredCheck = await db
      .select()
      .from(seatHolds)
      .where(eq(seatHolds.holdGroupId, validGroupId));
    expect(activeUnexpiredCheck[0]?.status).toBe('ACTIVE');

    // Now backdate seat3's hold and trigger admin manual expiration endpoint
    await db
      .update(seatHolds)
      .set({
        createdAt: new Date(Date.now() - 900_000),
        expiresAt: new Date(Date.now() - 60_000),
      })
      .where(eq(seatHolds.holdGroupId, validGroupId));

    const expireEndpointRes = await request(app.getHttpServer())
      .post('/api/v1/admin/showtimes/holds/expire')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);
    expect(expireEndpointRes.body.data.expiredHoldCount).toBe(1);
    expect(expireEndpointRes.body.data.restoredSeatCount).toBe(1);

    // Consume seat1 hold for sale: mismatched actor rejects, rightful holder succeeds
    const [testBooking] = await db
      .insert(bookings)
      .values({
        bookingReference: 'BKG-P7-TEST-001',
        customerId: customer2UserId,
        branchId: branch1Id,
        showtimeId: publishedShowtimeId,
        channel: 'ONLINE',
        status: 'CONFIRMED',
        subtotal: '20.00',
        totalAmount: '20.00',
        currency: 'USD',
      })
      .returning();

    await expect(
      seatLockingService.consumeHoldGroupForSale({
        holdGroupId: reclaimedGroupId,
        actorUserId: customer1UserId,
        bookingId: testBooking!.id,
      }),
    ).rejects.toThrow();

    await seatLockingService.consumeHoldGroupForSale({
      holdGroupId: reclaimedGroupId,
      actorUserId: customer2UserId,
      bookingId: testBooking!.id,
    });

    // Attempting to hold or admin-block a SOLD seat (seat1) MUST fail cleanly
    const holdSoldRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .send({ seatIds: [seat1] })
      .expect(409);
    expect(holdSoldRes.body.error).toBe(InventoryErrorCode.SeatAlreadySold);

    const blockSoldRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/showtimes/${publishedShowtimeId}/seats/block`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ seatIds: [seat1], reason: 'Attempt block sold seat' })
      .expect(409);
    expect(blockSoldRes.body.error).toBe(InventoryErrorCode.SeatAlreadySold);
  });

  it('6. handles admin seat blocking/unblocking, active hold override protection, and Idempotency-Key replay & conflicts', async () => {
    const [, seat2, seat3, seat4] = v1SellableSeatIds as [string, string, string, string];

    // Admin blocks seat4
    const blockRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/showtimes/${publishedShowtimeId}/seats/block`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        seatIds: [seat4],
        reason: 'Broken recliner cable',
        targetState: 'BLOCKED',
      })
      .expect(200);
    expect(blockRes.body.data.updatedSeatIds).toHaveLength(1);

    // Customer cannot hold blocked seat4
    const blockedHoldRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .send({ seatIds: [seat4] })
      .expect(409);
    expect(blockedHoldRes.body.error).toBe(InventoryErrorCode.SeatBlocked);

    // Admin unblocks seat4 -> back to AVAILABLE
    const unblockRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/showtimes/${publishedShowtimeId}/seats/unblock`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ seatIds: [seat4] })
      .expect(200);
    expect(unblockRes.body.data.updatedSeatIds).toHaveLength(1);

    // Customer1 holds seat2 with Idempotency-Key -> replay identical request returns identical holdGroupId
    const idemKey = `idem-p7-${randomUUID()}`;
    const firstIdemRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .set('Idempotency-Key', idemKey)
      .send({ seatIds: [seat2] })
      .expect(201);

    const replayRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .set('Idempotency-Key', idemKey)
      .send({ seatIds: [seat2] })
      .expect(201);
    expect(replayRes.body.data.holdGroupId).toBe(firstIdemRes.body.data.holdGroupId);

    // Same Idempotency-Key with different seatIds throws 409 IDEMPOTENCY_CONFLICT
    const conflictIdemRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .set('Idempotency-Key', idemKey)
      .send({ seatIds: [seat3] })
      .expect(409);
    expect(conflictIdemRes.body.error).toBe(InventoryErrorCode.IdempotencyConflict);

    // Admin trying to block held seat2 WITHOUT overrideActiveHold gets 409 SEAT_ALREADY_HELD
    const blockNoOverride = await request(app.getHttpServer())
      .post(`/api/v1/admin/showtimes/${publishedShowtimeId}/seats/block`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ seatIds: [seat2], reason: 'Emergency repair', overrideActiveHold: false })
      .expect(409);
    expect(blockNoOverride.body.error).toBe(InventoryErrorCode.SeatAlreadyHeld);

    // Admin blocking WITH overrideActiveHold: true revokes hold and blocks seat2
    const blockWithOverride = await request(app.getHttpServer())
      .post(`/api/v1/admin/showtimes/${publishedShowtimeId}/seats/block`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ seatIds: [seat2], reason: 'Emergency repair', overrideActiveHold: true })
      .expect(200);
    expect(blockWithOverride.body.data.updatedSeatIds).toHaveLength(1);
    expect(blockWithOverride.body.data.releasedHoldIds).toContain(
      firstIdemRes.body.data.seats[0].id,
    );

    // Cleanup unblock seat2 for socket tests
    await request(app.getHttpServer())
      .post(`/api/v1/admin/showtimes/${publishedShowtimeId}/seats/unblock`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ seatIds: [seat2] })
      .expect(200);
  });

  it('7. authenticates Socket.IO /realtime/seats connections, authorizes room subscriptions, emits post-commit events with monotonic versions, and syncs snapshots on reconnect', async () => {
    const [, seat2, seat3] = v1SellableSeatIds as [string, string, string];

    // 7a. Unauthenticated Socket.IO connection is rejected via auth.error & disconnected
    const unauthSocket = trackSocket(
      io(`${baseUrl}/realtime/seats`, {
        transports: ['websocket'],
        reconnection: false,
      }),
    );
    const unauthErr = await waitForSocketEvent<{ message: string }>(unauthSocket, 'auth.error');
    expect(unauthErr.message).toBeTruthy();

    // 7b. Branch 2 cashier cannot subscribe to Branch 1 showtime room
    const branch2Socket = trackSocket(
      io(`${baseUrl}/realtime/seats`, {
        transports: ['websocket'],
        auth: { token: branch2CashierAccessToken },
        reconnection: false,
      }),
    );
    await waitForSocketConnect(branch2Socket);
    const b2Ack = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      branch2Socket.emit('showtime.subscribe', { showtimeId: publishedShowtimeId }, resolve);
    });
    expect(b2Ack.ok).toBe(false);
    expect(b2Ack.error).toBe('BRANCH_ACCESS_DENIED');

    // 7c. Customer cannot subscribe to DRAFT showtime room
    const customerSocket = trackSocket(
      io(`${baseUrl}/realtime/seats`, {
        transports: ['websocket'],
        auth: { token: customer2AccessToken },
        reconnection: false,
      }),
    );
    await waitForSocketConnect(customerSocket);
    const draftAck = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
      customerSocket.emit('showtime.subscribe', { showtimeId: draftShowtimeId }, resolve);
    });
    expect(draftAck.ok).toBe(false);
    expect(draftAck.error).toBe('SHOWTIME_NOT_AVAILABLE');

    // 7d. Customer and Branch 1 POS cashier subscribe to publishedShowtimeId & receive initial snapshot
    const snapshotPromise = waitForSocketEvent<ShowtimeSeatMapResponseDto>(
      customerSocket,
      'seat.inventory.snapshot',
    );
    const custSubAck = await new Promise<{ ok: boolean; inventoryVersion: number }>((resolve) => {
      customerSocket.emit('showtime.subscribe', { showtimeId: publishedShowtimeId }, resolve);
    });
    expect(custSubAck.ok).toBe(true);
    const initialSnapshot = await snapshotPromise;
    expect(initialSnapshot.showtime.id).toBe(publishedShowtimeId);

    const posSocket = trackSocket(
      io(`${baseUrl}/realtime/seats`, {
        transports: ['websocket'],
        auth: { token: branch1CashierAccessToken },
        reconnection: false,
      }),
    );
    await waitForSocketConnect(posSocket);
    const posSubAck = await new Promise<{ ok: boolean; inventoryVersion: number }>((resolve) => {
      posSocket.emit('showtime.subscribe', { showtimeId: publishedShowtimeId }, resolve);
    });
    expect(posSubAck.ok).toBe(true);

    // 7e. Hold creation emits seat.held + seat.availability.updated to both Customer & POS sockets after DB commit
    const heldPromiseCustomer = waitForSocketEvent<RealtimeSeatUpdatePayloadDto>(
      customerSocket,
      'seat.held',
    );
    const heldPromisePos = waitForSocketEvent<RealtimeSeatUpdatePayloadDto>(posSocket, 'seat.held');
    const summaryPromise = waitForSocketEvent<RealtimeSeatUpdatePayloadDto>(
      customerSocket,
      'seat.availability.updated',
    );

    const holdRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .send({ seatIds: [seat2] })
      .expect(201);

    const [heldCustPayload, heldPosPayload, summaryPayload] = await Promise.all([
      heldPromiseCustomer,
      heldPromisePos,
      summaryPromise,
    ]);

    expect(heldCustPayload.eventType).toBe('seat.held');
    expect(heldCustPayload.seats[0]?.seatId).toBe(seat2);
    expect(heldCustPayload.seats[0]?.state).toBe('HELD');
    expect(heldCustPayload.eventVersion).toBeGreaterThan(initialSnapshot.showtime.inventoryVersion);
    expect(heldPosPayload.eventVersion).toBe(heldCustPayload.eventVersion);
    expect(summaryPayload.eventVersion).toBe(heldCustPayload.eventVersion);
    expect(summaryPayload.seats[0]?.state).toBe('HELD');

    // 7f. Failed 409 hold attempt MUST emit zero events
    let spuriousEvents = 0;
    const countSpy = () => {
      spuriousEvents += 1;
    };
    customerSocket.on('seat.held', countSpy);
    await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${publishedShowtimeId}/holds`)
      .set('Authorization', `Bearer ${customer2AccessToken}`)
      .send({ seatIds: [seat2] })
      .expect(409);
    await new Promise((r) => setTimeout(r, 150));
    customerSocket.off('seat.held', countSpy);
    expect(spuriousEvents).toBe(0);

    // 7g. Release emits seat.released with monotonically higher version
    const releasedPromise = waitForSocketEvent<RealtimeSeatUpdatePayloadDto>(
      customerSocket,
      'seat.released',
    );
    await request(app.getHttpServer())
      .delete(`/api/v1/customer/holds/${holdRes.body.data.holdGroupId}`)
      .set('Authorization', `Bearer ${customer1AccessToken}`)
      .expect(200);
    const releasedPayload = await releasedPromise;
    expect(releasedPayload.eventType).toBe('seat.released');
    expect(releasedPayload.eventVersion).toBeGreaterThan(heldCustPayload.eventVersion);

    // 7h. Admin block emits seat.blocked; expiration emits seat.hold.expired
    const blockedPromise = waitForSocketEvent<RealtimeSeatUpdatePayloadDto>(
      posSocket,
      'seat.blocked',
    );
    await request(app.getHttpServer())
      .post(`/api/v1/admin/showtimes/${publishedShowtimeId}/seats/block`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ seatIds: [seat3], reason: 'Socket verification block' })
      .expect(200);
    const blockedPayload = await blockedPromise;
    expect(blockedPayload.eventType).toBe('seat.blocked');
    expect(blockedPayload.eventVersion).toBeGreaterThan(releasedPayload.eventVersion);

    // 7i. Reconnecting client subscribes and receives authoritative DB snapshot matching blocked state & latest version
    const reconnectSocket = trackSocket(
      io(`${baseUrl}/realtime/seats`, {
        transports: ['websocket'],
        auth: { token: customer1AccessToken },
        reconnection: false,
      }),
    );
    await waitForSocketConnect(reconnectSocket);
    const reconnectSnapPromise = waitForSocketEvent<ShowtimeSeatMapResponseDto>(
      reconnectSocket,
      'seat.inventory.snapshot',
    );
    await new Promise((resolve) => {
      reconnectSocket.emit('showtime.subscribe', { showtimeId: publishedShowtimeId }, resolve);
    });
    const reconnectSnapshot = await reconnectSnapPromise;
    expect(reconnectSnapshot.showtime.inventoryVersion).toBe(blockedPayload.eventVersion);
    const reconnectSeat3 = reconnectSnapshot.sections[0]!.rows[0]!.seats.find(
      (s) => s.seatId === seat3,
    );
    expect(reconnectSeat3?.state).toBe('BLOCKED');
  });
});
