import { randomUUID } from 'node:crypto';

import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  and,
  auditLogs,
  bookings,
  bookingSeats,
  branchEmployees,
  branches,
  branchSettings,
  cinemas,
  discounts,
  eq,
  movies,
  notifications,
  paymentTransactions,
  paymentWebhookEvents,
  permissions,
  refunds,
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
  type BookingDetailDto,
  BookingErrorCode,
  PermissionCode,
  RoleCode,
} from '@scenovix/shared';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import type { AppConfiguration } from '../src/config/app.config';
import { DatabaseService } from '../src/database/database.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { InventoryInitializationService } from '../src/modules/inventory/inventory-initialization.service';
import { SandboxTestPaymentProvider } from '../src/modules/payment-providers/sandbox-test.provider';
import { BookingExpirationService } from '../src/modules/payments/booking-expiration.service';

describe('Phase 10 Booking Engine, Payment Gateway, Webhooks, Reconciliation & Refunds (e2e)', () => {
  let app: INestApplication<App>;
  let pgTest: PgliteTestInstance;
  let db: ScenovixDatabase;
  let sandboxProvider: SandboxTestPaymentProvider;
  let bookingExpirationService: BookingExpirationService;

  let adminAccessToken: string;
  let branch1ManagerToken: string;
  let customer1Token: string;
  let customer2Token: string;

  let branch1Id: string;
  let branch2Id: string;
  let movieId: string;
  let showtime1Id: string;
  let showtime2Id: string;
  let seatIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'phase10-e2e-access-secret-minimum-32-chars';
    process.env.JWT_REFRESH_SECRET = 'phase10-e2e-refresh-secret-minimum-32-chars';
    process.env.CORS_ORIGIN = 'http://localhost:3000';
    process.env.PAYMENT_PROVIDER = 'sandbox_test';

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

    sandboxProvider = app.get(SandboxTestPaymentProvider);
    bookingExpirationService = app.get(BookingExpirationService);
    const initService = app.get(InventoryInitializationService);
    const passwordService = app.get(PasswordService);

    const hash = await passwordService.hash('StrongPass!123');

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
        {
          code: RoleCode.BranchManager,
          name: 'Branch Manager',
          isSystem: true,
          isBranchScoped: true,
        },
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

    await db.insert(rolePermissions).values(
      [
        PermissionCode.BranchView,
        PermissionCode.PaymentView,
        PermissionCode.PaymentRefund,
        PermissionCode.BookingView,
      ].map((code) => ({
        roleId: roleMap.get(RoleCode.BranchManager)!,
        permissionId: permMap.get(code)!,
      })),
    );

    await db.insert(rolePermissions).values(
      [
        PermissionCode.MovieView,
        PermissionCode.CinemaView,
        PermissionCode.SeatingView,
        PermissionCode.BookingCreate,
        PermissionCode.BookingView,
        PermissionCode.BookingCancel,
      ].map((code) => ({
        roleId: roleMap.get(RoleCode.Customer)!,
        permissionId: permMap.get(code)!,
      })),
    );

    const insertedBranches = await db
      .insert(branches)
      .values([
        {
          name: 'Dhaka Gulshan Cineplex',
          code: 'DHK-10',
          slug: 'dhaka-gulshan-10',
          address: '45 Gulshan Avenue',
          city: 'Dhaka',
          country: 'BD',
          openingTime: '10:00:00',
          closingTime: '23:59:00',
          timezone: 'Asia/Dhaka',
          currency: 'BDT',
          status: 'ACTIVE',
        },
        {
          name: 'Manhattan Cinema Annex',
          code: 'NYC-10',
          slug: 'manhattan-annex-10',
          address: '200 Broadway',
          city: 'New York',
          country: 'US',
          openingTime: '09:00:00',
          closingTime: '23:59:00',
          timezone: 'America/New_York',
          currency: 'USD',
          status: 'ACTIVE',
        },
      ])
      .returning();

    branch1Id = insertedBranches[0]!.id;
    branch2Id = insertedBranches[1]!.id;

    // Configure exact branch fee & tax ONLY on branch 1 (0.00 fee/tax unless configured!)
    await db.insert(branchSettings).values([
      {
        branchId: branch1Id,
        defaultHoldDurationSeconds: 600,
        maxSeatsPerBooking: 6,
        taxRatePercent: '10.00',
        serviceFeeAmount: '20.00',
        metadata: {
          cancellationPolicy: {
            allowCustomerCancellation: false,
            cancellationCutoffMinutes: 0,
          },
        },
      },
      {
        branchId: branch2Id,
        defaultHoldDurationSeconds: 600,
        maxSeatsPerBooking: 6,
        taxRatePercent: '0.00',
        serviceFeeAmount: '0.00',
      },
    ]);

    const [catReg, catVip] = await db
      .insert(seatCategories)
      .values([
        {
          code: 'REGULAR',
          name: 'Regular',
          categoryType: 'STANDARD',
          colorHex: '#38bdf8',
          basePriceMultiplier: '1.00',
          isSellable: true,
          isActive: true,
          displayOrder: 0,
        },
        {
          code: 'VIP',
          name: 'VIP Lounge',
          categoryType: 'VIP',
          colorHex: '#f59e0b',
          basePriceMultiplier: '1.50',
          isSellable: true,
          isActive: true,
          displayOrder: 1,
        },
      ])
      .returning();

    const [cinema1] = await db
      .insert(cinemas)
      .values({
        branchId: branch1Id,
        name: 'Starlight Dhaka 1',
        code: 'STL-1',
        status: 'ACTIVE',
      })
      .returning();

    const [cinema2] = await db
      .insert(cinemas)
      .values({
        branchId: branch2Id,
        name: 'Manhattan Hall 1',
        code: 'MNH-1',
        status: 'ACTIVE',
      })
      .returning();

    const [screen1] = await db
      .insert(screens)
      .values({
        branchId: branch1Id,
        cinemaId: cinema1!.id,
        name: 'IMAX Dhaka',
        code: 'SCR-1',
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

    const [screen2] = await db
      .insert(screens)
      .values({
        branchId: branch2Id,
        cinemaId: cinema2!.id,
        name: 'Hall B',
        code: 'SCR-2',
        screenNumber: 1,
        screenType: 'STANDARD_2D',
        orientation: 'FRONT_CENTER',
        screenWidth: '14.000',
        screenHeight: '8.000',
        screenPositionConfig: { centerX: 50, centerY: 0, centerZ: 2.5, tiltDegrees: 3 },
        defaultTurnaroundMinutes: 20,
        status: 'ACTIVE',
      })
      .returning();

    const [lv1] = await db
      .insert(screenLayoutVersions)
      .values({
        screenId: screen1!.id,
        versionNumber: 1,
        name: 'v1',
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

    const [lv2] = await db
      .insert(screenLayoutVersions)
      .values({
        screenId: screen2!.id,
        versionNumber: 1,
        name: 'v1',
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

    const [sec1] = await db
      .insert(seatingSections)
      .values({
        layoutVersionId: lv1!.id,
        name: 'Orchestra',
        sectionCode: 'ORCH',
        sectionType: 'CENTER',
        displayOrder: 0,
        xPosition: '10',
        yPosition: '20',
        width: '80',
        height: '50',
      })
      .returning();

    const [sec2] = await db
      .insert(seatingSections)
      .values({
        layoutVersionId: lv2!.id,
        name: 'Main',
        sectionCode: 'M',
        sectionType: 'CENTER',
        displayOrder: 0,
        xPosition: '10',
        yPosition: '20',
        width: '80',
        height: '50',
      })
      .returning();

    const [row1] = await db
      .insert(seatRows)
      .values({
        layoutVersionId: lv1!.id,
        sectionId: sec1!.id,
        rowLabel: 'A',
        rowOrder: 0,
        xPosition: '20',
        yPosition: '30',
        elevationZ: '1.0',
        seatSpacing: '5',
      })
      .returning();

    const [row2] = await db
      .insert(seatRows)
      .values({
        layoutVersionId: lv2!.id,
        sectionId: sec2!.id,
        rowLabel: 'A',
        rowOrder: 0,
        xPosition: '20',
        yPosition: '30',
        elevationZ: '1.0',
        seatSpacing: '5',
      })
      .returning();

    const insertedSeats1 = await db
      .insert(seats)
      .values(
        [1, 2, 3, 4, 5, 6].map((num) => ({
          layoutVersionId: lv1!.id,
          sectionId: sec1!.id,
          rowId: row1!.id,
          seatNumber: num,
          seatLabel: `A${num}`,
          categoryId: num >= 5 ? catVip!.id : catReg!.id,
          xPosition: String(20 + num * 8),
          yPosition: '35',
          zPosition: '1.0',
          isSellable: true,
          status: 'ACTIVE' as const,
        })),
      )
      .returning();
    seatIds = insertedSeats1.map((s) => s.id);

    await db.insert(seats).values(
      [1, 2].map((num) => ({
        layoutVersionId: lv2!.id,
        sectionId: sec2!.id,
        rowId: row2!.id,
        seatNumber: num,
        seatLabel: `M-A${num}`,
        categoryId: catReg!.id,
        xPosition: String(20 + num * 8),
        yPosition: '35',
        zPosition: '1.0',
        isSellable: true,
        status: 'ACTIVE' as const,
      })),
    );

    const [movie] = await db
      .insert(movies)
      .values({
        title: 'Starlight Horizon',
        slug: 'starlight-horizon-p10',
        description: 'Phase 10 E2E movie.',
        durationMinutes: 130,
        releaseDate: '2026-11-01',
        ageRating: 'PG-13',
        language: 'English',
        status: 'NOW_SHOWING',
      })
      .returning();
    movieId = movie!.id;

    const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const futureEnd = new Date(futureStart.getTime() + 130 * 60_000);
    const turnaroundEnds = new Date(futureEnd.getTime() + 25 * 60_000);

    const [st1, st2] = await db
      .insert(showtimes)
      .values([
        {
          movieId,
          branchId: branch1Id,
          screenId: screen1!.id,
          layoutVersionId: lv1!.id,
          startTime: futureStart,
          endTime: futureEnd,
          turnaroundEndsAt: turnaroundEnds,
          turnaroundMinutes: 25,
          language: 'English',
          basePrice: '400.00',
          pricingCurrency: 'BDT',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
        {
          movieId,
          branchId: branch2Id,
          screenId: screen2!.id,
          layoutVersionId: lv2!.id,
          startTime: futureStart,
          endTime: futureEnd,
          turnaroundEndsAt: turnaroundEnds,
          turnaroundMinutes: 25,
          language: 'English',
          basePrice: '20.00',
          pricingCurrency: 'USD',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      ])
      .returning();

    showtime1Id = st1!.id;
    showtime2Id = st2!.id;

    await initService.initializeForShowtime(showtime1Id);
    await initService.initializeForShowtime(showtime2Id);

    // Seed promo codes
    const yesterday = new Date(Date.now() - 86_400_000);
    const nextWeek = new Date(Date.now() + 7 * 86_400_000);
    const pastEnd = new Date(Date.now() - 3600_000);
    await db.insert(discounts).values([
      {
        code: 'DHAKA10',
        name: '10% Dhaka Promo',
        branchId: branch1Id,
        discountType: 'PERCENTAGE',
        discountValue: '10.00',
        maxDiscountAmount: '200.00',
        minBookingAmount: '300.00',
        usageLimit: 10,
        perUserLimit: 5,
        validFrom: yesterday,
        validUntil: nextWeek,
        isActive: true,
      },
      {
        code: 'LIMITED1',
        name: 'Single-Redemption Flash Deal',
        branchId: branch1Id,
        discountType: 'FIXED',
        discountValue: '100.00',
        minBookingAmount: '100.00',
        usageLimit: 1,
        perUserLimit: 1,
        validFrom: yesterday,
        validUntil: nextWeek,
        isActive: true,
      },
      {
        code: 'EXPIRED50',
        name: 'Expired Promo',
        branchId: branch1Id,
        discountType: 'FIXED',
        discountValue: '50.00',
        validFrom: new Date(Date.now() - 7 * 86_400_000),
        validUntil: pastEnd,
        isActive: true,
      },
      {
        code: 'OTHERBRANCH',
        name: 'Branch 2 Only',
        branchId: branch2Id,
        discountType: 'FIXED',
        discountValue: '5.00',
        validFrom: yesterday,
        validUntil: nextWeek,
        isActive: true,
      },
    ]);

    const createUser = async (
      email: string,
      displayName: string,
      roleCode: RoleCode,
      userType: 'CUSTOMER' | 'EMPLOYEE' | 'SUPER_ADMIN',
      branchId?: string,
    ) => {
      const [u] = await db
        .insert(users)
        .values({ email, status: 'ACTIVE', emailVerifiedAt: new Date() })
        .returning();
      await db.insert(userCredentials).values({ userId: u!.id, passwordHash: hash });
      await db.insert(userProfiles).values({
        userId: u!.id,
        firstName: displayName.split(' ')[0] ?? 'Test',
        lastName: displayName.split(' ')[1] ?? 'User',
        displayName,
      });
      await db.insert(userRoles).values({
        userId: u!.id,
        roleId: roleMap.get(roleCode)!,
        branchId: branchId ?? null,
      });
      if (branchId && userType === 'EMPLOYEE') {
        await db.insert(branchEmployees).values({
          userId: u!.id,
          branchId,
          employeeCode: `EMP-${u!.id.slice(0, 6)}`,
          employeeStatus: 'ACTIVE',
        });
      }
      return u!.id;
    };

    await createUser('super@scenovix.test', 'Super Admin', RoleCode.SuperAdmin, 'SUPER_ADMIN');
    await createUser(
      'mgr1@scenovix.test',
      'Dhaka Manager',
      RoleCode.BranchManager,
      'EMPLOYEE',
      branch1Id,
    );
    await createUser('cust1@scenovix.test', 'Customer One', RoleCode.Customer, 'CUSTOMER');
    await createUser('cust2@scenovix.test', 'Customer Two', RoleCode.Customer, 'CUSTOMER');

    const login = async (endpoint: string, identifier: string) => {
      const res = await request(app.getHttpServer())
        .post(endpoint)
        .send({ identifier, password: 'StrongPass!123' });
      return res.body.data.accessToken as string;
    };

    adminAccessToken = await login('/api/v1/auth/admin/login', 'super@scenovix.test');
    branch1ManagerToken = await login('/api/v1/auth/employee/login', 'mgr1@scenovix.test');
    customer1Token = await login('/api/v1/auth/customer/login', 'cust1@scenovix.test');
    customer2Token = await login('/api/v1/auth/customer/login', 'cust2@scenovix.test');
  });

  afterAll(async () => {
    await app?.close();
    await pgTest?.close();
  });

  async function holdSeats(token: string, targetShowtimeId: string, targetSeats: string[]) {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${targetShowtimeId}/holds`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: targetSeats });
    expect(res.status).toBe(201);
    return res.body.data.holdGroupId as string;
  }

  it('1. creates booking from valid hold with exact decimal totals, promo discount, immutable snapshots, and concurrent duplicate protection', async () => {
    const targetSeats = [seatIds[0]!, seatIds[4]!]; // 400.00 + 600.00 = 1000.00 BDT
    const holdGroupId = await holdSeats(customer1Token, showtime1Id, targetSeats);

    // Reject expired promo, wrong-branch promo, wrong customer hold, wrong showtime
    const expPromoRes = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings/quote')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ holdGroupId, showtimeId: showtime1Id, promoCode: 'EXPIRED50' });
    expect(expPromoRes.status).toBe(400);
    expect(expPromoRes.body.error).toBe(BookingErrorCode.PromoExpired);

    const otherBranchPromoRes = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings/quote')
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ holdGroupId, showtimeId: showtime1Id, promoCode: 'OTHERBRANCH' });
    expect(otherBranchPromoRes.status).toBe(400);
    expect(otherBranchPromoRes.body.error).toBe(BookingErrorCode.PromoNotEligible);

    const otherCustRes = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${customer2Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ holdGroupId, showtimeId: showtime1Id });
    expect(otherCustRes.status).toBe(403);
    expect(otherCustRes.body.error).toBe(BookingErrorCode.HoldNotOwned);

    const wrongShowtimeRes = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${customer1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ holdGroupId, showtimeId: showtime2Id });
    expect(wrongShowtimeRes.status).toBe(400);

    // Concurrent conversion race with distinct keys -> strictly ONE succeeds, second gets 409!
    const idemA = randomUUID();
    const idemB = randomUUID();
    const [race1, race2] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/customer/bookings')
        .set('Authorization', `Bearer ${customer1Token}`)
        .set('Idempotency-Key', idemA)
        .send({ holdGroupId, showtimeId: showtime1Id, promoCode: 'DHAKA10' }),
      request(app.getHttpServer())
        .post('/api/v1/customer/bookings')
        .set('Authorization', `Bearer ${customer1Token}`)
        .set('Idempotency-Key', idemB)
        .send({ holdGroupId, showtimeId: showtime1Id, promoCode: 'DHAKA10' }),
    ]);

    const sortedStatuses = [race1.status, race2.status].sort();
    expect(sortedStatuses).toEqual([201, 409]);
    const winner = race1.status === 201 ? race1 : race2;
    const winnerIdem = race1.status === 201 ? idemA : idemB;

    const booking = winner.body.data as BookingDetailDto;
    expect(booking.bookingReference).toMatch(/^SCX-[A-Z0-9]{6}-[A-Z0-9]{4}$/);
    // Pricing: subtotal 1000.00 - 10% (100.00) = 900.00 + 20.00 service fee = 920.00 + 10% tax (92.00) = 1012.00
    expect(booking.subtotal).toBe('1000.00');
    expect(booking.discountAmount).toBe('100.00');
    expect(booking.serviceFeeAmount).toBe('20.00');
    expect(booking.taxAmount).toBe('92.00');
    expect(booking.totalAmount).toBe('1012.00');
    expect(booking.currency).toBe('BDT');
    expect(booking.status).toBe('PENDING');

    // Replaying SAME idempotency key + SAME payload returns exact same booking
    const replayRes = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${customer1Token}`)
      .set('Idempotency-Key', winnerIdem)
      .send({ holdGroupId, showtimeId: showtime1Id, promoCode: 'DHAKA10' });
    expect([200, 201]).toContain(replayRes.status);
    expect(replayRes.body.data.id).toBe(booking.id);

    // Reusing SAME idempotency key with DIFFERENT payload rejects cleanly
    const conflictKeyRes = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${customer1Token}`)
      .set('Idempotency-Key', winnerIdem)
      .send({ holdGroupId, showtimeId: showtime1Id });
    expect(conflictKeyRes.status).toBe(409);
    expect(conflictKeyRes.body.error).toBe(BookingErrorCode.IdempotencyConflict);

    // Verify customer 2 cannot hold those seats OR view customer 1's booking
    const stealHoldRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${showtime1Id}/holds`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[0]!] });
    expect(stealHoldRes.status).toBe(409);

    const viewOtherRes = await request(app.getHttpServer())
      .get(`/api/v1/customer/bookings/${booking.id}`)
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(viewOtherRes.status).toBe(403);

    // Verify immutable historical snapshot even if source movie title mutates later
    await db
      .update(movies)
      .set({ title: 'Renamed Movie Title After Booking' })
      .where(eq(movies.id, movieId));

    const detailAfterRename = await request(app.getHttpServer())
      .get(`/api/v1/customer/bookings/${booking.id}`)
      .set('Authorization', `Bearer ${customer1Token}`);
    expect(detailAfterRename.status).toBe(200);
    expect(detailAfterRename.body.data.movieTitle).toBe('Starlight Horizon');
  });

  it('2. rejects expired holds and prevents concurrent promo usage_limit overshoot', async () => {
    // Seed an expired hold and confirm rejection
    const holdToExpire = await holdSeats(customer1Token, showtime1Id, [seatIds[1]!]);
    await db
      .update(seatHolds)
      .set({
        createdAt: new Date(Date.now() - 120_000),
        expiresAt: new Date(Date.now() - 10_000),
      })
      .where(eq(seatHolds.holdGroupId, holdToExpire));

    const expBookingRes = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${customer1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ holdGroupId: holdToExpire, showtimeId: showtime1Id });
    expect(expBookingRes.status).toBe(409);
    expect(expBookingRes.body.error).toBe(BookingErrorCode.HoldExpired);

    // Cancel or reclaim expired hold so seat 1 is available again
    await db
      .update(seatHolds)
      .set({ status: 'EXPIRED', releasedAt: new Date() })
      .where(eq(seatHolds.holdGroupId, holdToExpire));
    await db
      .update(showtimeSeats)
      .set({ status: 'AVAILABLE' })
      .where(and(eq(showtimeSeats.showtimeId, showtime1Id), eq(showtimeSeats.seatId, seatIds[1]!)));

    // Race two customers for LIMITED1 (usageLimit = 1)
    const holdC1 = await holdSeats(customer1Token, showtime1Id, [seatIds[1]!]);
    const holdC2 = await holdSeats(customer2Token, showtime1Id, [seatIds[2]!]);

    const [p1, p2] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/customer/bookings')
        .set('Authorization', `Bearer ${customer1Token}`)
        .set('Idempotency-Key', randomUUID())
        .send({ holdGroupId: holdC1, showtimeId: showtime1Id, promoCode: 'LIMITED1' }),
      request(app.getHttpServer())
        .post('/api/v1/customer/bookings')
        .set('Authorization', `Bearer ${customer2Token}`)
        .set('Idempotency-Key', randomUUID())
        .send({ holdGroupId: holdC2, showtimeId: showtime1Id, promoCode: 'LIMITED1' }),
    ]);

    expect([p1.status, p2.status].sort()).toEqual([201, 409]);

    const [promoRow] = await db.select().from(discounts).where(eq(discounts.code, 'LIMITED1'));
    expect(promoRow!.usageCount).toBe(1);
  });

  it('3. handles payment initiation, return verification without trusting redirects, amount mismatch protection, signed webhooks, and deduplication', async () => {
    const holdId = await holdSeats(customer2Token, showtime1Id, [seatIds[3]!]);
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${customer2Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ holdGroupId: holdId, showtimeId: showtime1Id });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.data.id as string;

    const payKey = randomUUID();
    const initRes1 = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingId}/payment`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .set('Idempotency-Key', payKey)
      .send({ paymentMethod: 'BKASH' });
    expect(initRes1.status).toBe(201);
    const providerRef = initRes1.body.data.providerReference as string;
    const paymentId = initRes1.body.data.paymentId as string;

    // Replay payment initiation idempotently
    const initResReplay = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingId}/payment`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .set('Idempotency-Key', payKey)
      .send({ paymentMethod: 'BKASH' });
    expect(initResReplay.status).toBe(201);
    expect(initResReplay.body.data.paymentId).toBe(paymentId);

    // Calling verify while still PROCESSING NEVER confirms booking
    const prematureVerify = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingId}/payment/verify`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({ paymentId, providerReference: providerRef });
    expect(prematureVerify.status).toBe(200);
    expect(prematureVerify.body.data.verified).toBe(false);
    expect(prematureVerify.body.data.bookingStatus).toBe('PENDING');

    // Amount mismatch tampering in gateway -> rejected cleanly & flagged FAILED
    sandboxProvider.setTestSessionOutcome(providerRef, {
      status: 'PAID',
      amount: '1.00',
    });
    const mismatchVerify = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingId}/payment/verify`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({ paymentId, providerReference: providerRef });
    expect(mismatchVerify.status).toBe(200);
    expect(mismatchVerify.body.data.verified).toBe(false);
    expect(mismatchVerify.body.data.paymentStatus).toBe('FAILED');
    expect(mismatchVerify.body.data.bookingStatus).toBe('PENDING');

    // Start fresh retry payment attempt on still-PENDING booking
    const retryRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingId}/payment`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ paymentMethod: 'CARD' });
    expect(retryRes.status).toBe(201);
    const retryRef = retryRes.body.data.providerReference as string;

    // Forged webhook signature -> 401 Unauthorized
    const webhookPayload = {
      eventId: `evt-good-${retryRef}`,
      providerReference: retryRef,
      status: 'VALID',
      amount: retryRes.body.data.amount,
      currency: 'BDT',
    };
    const forgedWebhook = await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks/sandbox_test')
      .set('X-Scenovix-Signature', 'forged-bad-signature')
      .send(webhookPayload);
    expect(forgedWebhook.status).toBe(401);

    // Valid signed webhook -> confirms booking & transitions seats HELD -> SOLD
    const validSig = sandboxProvider.signWebhookPayload(webhookPayload);
    const goodWebhook = await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks/sandbox_test')
      .set('X-Scenovix-Signature', validSig)
      .send(webhookPayload);
    expect(goodWebhook.status).toBe(200);
    expect(goodWebhook.body.data.verified).toBe(true);
    expect(goodWebhook.body.data.duplicate).toBe(false);

    // Duplicate delivery of the same signed webhook -> idempotent no-op
    const dupWebhook = await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks/sandbox_test')
      .set('X-Scenovix-Signature', validSig)
      .send(webhookPayload);
    expect(dupWebhook.status).toBe(200);
    expect(dupWebhook.body.data.duplicate).toBe(true);

    // Confirm final booking state, SOLD seat status, single notification & capture txn
    const confirmedDetail = await request(app.getHttpServer())
      .get(`/api/v1/customer/bookings/${bookingId}`)
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(confirmedDetail.body.data.status).toBe('CONFIRMED');
    expect(confirmedDetail.body.data.paymentStatus).toBe('PAID');

    const [soldSeat] = await db
      .select()
      .from(showtimeSeats)
      .where(and(eq(showtimeSeats.showtimeId, showtime1Id), eq(showtimeSeats.seatId, seatIds[3]!)));
    expect(soldSeat!.status).toBe('SOLD');

    const webhookEvents = await db
      .select()
      .from(paymentWebhookEvents)
      .where(eq(paymentWebhookEvents.bookingId, bookingId));
    expect(webhookEvents).toHaveLength(1);

    const txns = await db
      .select()
      .from(paymentTransactions)
      .where(eq(paymentTransactions.paymentId, retryRes.body.data.paymentId));
    const captures = txns.filter((t) => t.transactionType === 'CAPTURE');
    expect(captures).toHaveLength(1);

    const notifs = await db
      .select()
      .from(notifications)
      .where(eq(notifications.type, 'PAYMENT_SUCCEEDED'));
    expect(notifs.length).toBeGreaterThanOrEqual(1);
  });

  it('4. executes expiration worker cleanly and prevents double-booking under late payment conflict vs safe reacquisition', async () => {
    // 4a. Pending overdue unpaid booking expires and releases seat back to AVAILABLE
    const holdA = await holdSeats(customer1Token, showtime1Id, [seatIds[5]!]);
    const bA = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${customer1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ holdGroupId: holdA, showtimeId: showtime1Id });
    const bookingAId = bA.body.data.id as string;

    const payARes = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingAId}/payment`)
      .set('Authorization', `Bearer ${customer1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ paymentMethod: 'BKASH' });
    const payARef = payARes.body.data.providerReference as string;

    // Force expiry past due while gateway still PENDING/PROCESSING (NOT paid)
    await db
      .update(bookings)
      .set({ expiresAt: new Date(Date.now() - 5000) })
      .where(eq(bookings.id, bookingAId));

    const sweep1 = await bookingExpirationService.expireOverdueBookings();
    expect(sweep1.expiredBookingIds).toContain(bookingAId);

    const [seat5AfterExpiry] = await db
      .select()
      .from(showtimeSeats)
      .where(and(eq(showtimeSeats.showtimeId, showtime1Id), eq(showtimeSeats.seatId, seatIds[5]!)));
    expect(seat5AfterExpiry!.status).toBe('AVAILABLE');

    // 4b. Customer 2 now steals & buys seat 5 legitimately before late payment arrives for Customer 1
    const holdB = await holdSeats(customer2Token, showtime1Id, [seatIds[5]!]);
    const bB = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${customer2Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ holdGroupId: holdB, showtimeId: showtime1Id });
    const bookingBId = bB.body.data.id as string;
    const payB = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingBId}/payment`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ paymentMethod: 'CARD' });
    sandboxProvider.setTestSessionOutcome(payB.body.data.providerReference, { status: 'PAID' });
    await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingBId}/payment/verify`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .send({ paymentId: payB.body.data.paymentId });

    // Now late payment arrives for expired bookingAId! Seat 5 is SOLD to Customer 2.
    sandboxProvider.setTestSessionOutcome(payARef, { status: 'PAID' });
    const lateConflictRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingAId}/payment/verify`)
      .set('Authorization', `Bearer ${customer1Token}`)
      .send({ paymentId: payARes.body.data.paymentId });
    expect(lateConflictRes.status).toBe(200);
    expect(lateConflictRes.body.data.verified).toBe(false);
    expect(lateConflictRes.body.data.requiresManualReview).toBe(true);
    expect(lateConflictRes.body.data.bookingStatus).toBe('EXPIRED');

    // Seat 5 remains owned by bookingBId (NO double-booking!)
    const [seat5Final] = await db
      .select()
      .from(showtimeSeats)
      .where(and(eq(showtimeSeats.showtimeId, showtime1Id), eq(showtimeSeats.seatId, seatIds[5]!)));
    expect(seat5Final!.bookingId).toBe(bookingBId);

    // Late refund record + manual review audit must exist
    const queuedRefunds = await db.select().from(refunds).where(eq(refunds.bookingId, bookingAId));
    expect(queuedRefunds).toHaveLength(1);
    expect(queuedRefunds[0]!.status).toBe('PENDING');

    const conflictAudit = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'LATE_PAYMENT_SEAT_CONFLICT_MANUAL_REVIEW'));
    expect(conflictAudit.length).toBeGreaterThanOrEqual(1);
  });

  it('5. enforces cancellation policy and supports idempotent staff refunds & seat release on full refund', async () => {
    // Pick a confirmed booking on branch1 (customer self-refund is disallowed by branch1 policy)
    const custList = await request(app.getHttpServer())
      .get('/api/v1/customer/bookings?status=CONFIRMED')
      .set('Authorization', `Bearer ${customer2Token}`);
    expect(custList.status).toBe(200);
    expect(custList.body.data.items.length).toBeGreaterThanOrEqual(1);
    const targetBookingId = custList.body.data.items[0].id as string;

    // Customer refund rejected per policy
    const custRefundRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${targetBookingId}/refunds`)
      .set('Authorization', `Bearer ${customer2Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ reason: 'Changed my mind' });
    expect(custRefundRes.status).toBe(409);
    expect(custRefundRes.body.error).toBe(BookingErrorCode.RefundNotPermitted);

    // Branch manager from branch1 requests failed refund first -> booking reverts to CONFIRMED cleanly
    const failedRefundRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/bookings/${targetBookingId}/refunds`)
      .set('Authorization', `Bearer ${branch1ManagerToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ reason: 'simulate_refund_fail test', amount: '100.00' });
    expect(failedRefundRes.status).toBe(201);
    expect(failedRefundRes.body.data.status).toBe('FAILED');

    const afterFailedRefund = await request(app.getHttpServer())
      .get(`/api/v1/admin/bookings/${targetBookingId}`)
      .set('Authorization', `Bearer ${adminAccessToken}`);
    expect(afterFailedRefund.body.data.status).toBe('CONFIRMED');

    // Authorized full refund via Super Admin with idempotency check
    const fullRefundKey = randomUUID();
    const okRefund1 = await request(app.getHttpServer())
      .post(`/api/v1/admin/bookings/${targetBookingId}/refunds`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .set('Idempotency-Key', fullRefundKey)
      .send({ reason: 'Customer event reschedule approved by management' });
    expect(okRefund1.status).toBe(201);
    expect(okRefund1.body.data.status).toBe('SUCCEEDED');

    // Replay same refund idempotency key -> exact same refund row
    const okRefundReplay = await request(app.getHttpServer())
      .post(`/api/v1/admin/bookings/${targetBookingId}/refunds`)
      .set('Authorization', `Bearer ${adminAccessToken}`)
      .set('Idempotency-Key', fullRefundKey)
      .send({ reason: 'Customer event reschedule approved by management' });
    expect(okRefundReplay.status).toBe(201);
    expect(okRefundReplay.body.data.id).toBe(okRefund1.body.data.id);

    const afterFullRefund = await request(app.getHttpServer())
      .get(`/api/v1/admin/bookings/${targetBookingId}`)
      .set('Authorization', `Bearer ${adminAccessToken}`);
    expect(afterFullRefund.body.data.status).toBe('REFUNDED');
    expect(afterFullRefund.body.data.paymentStatus).toBe('REFUNDED');

    // Verify seats of refunded booking are now restored to AVAILABLE cleanly
    const linkedSeatLinks = await db
      .select()
      .from(bookingSeats)
      .where(eq(bookingSeats.bookingId, targetBookingId));
    for (const s of linkedSeatLinks) {
      const [inv] = await db
        .select()
        .from(showtimeSeats)
        .where(and(eq(showtimeSeats.showtimeId, s.showtimeId), eq(showtimeSeats.seatId, s.seatId)));
      expect(inv!.status).toBe('AVAILABLE');
      expect(inv!.bookingId).toBeNull();
    }
  });
});
