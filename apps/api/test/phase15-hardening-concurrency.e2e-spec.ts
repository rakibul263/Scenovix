import { randomUUID } from 'node:crypto';

import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  and,
  auditLogs,
  bookings,
  branchEmployees,
  branches,
  branchSettings,
  cinemas,
  eq,
  movies,
  paymentTransactions,
  paymentWebhookEvents,
  permissions,
  posTerminals,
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
  ticketCheckins,
  tickets,
  userCredentials,
  userProfiles,
  userRoles,
  users,
} from '@scenovix/database';
import { createPgliteTestInstance, type PgliteTestInstance } from '@scenovix/database/testing';
import { PermissionCode, RoleCode } from '@scenovix/shared';
import cookieParser from 'cookie-parser';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { io, type Socket as ClientSocket } from 'socket.io-client';
import request from 'supertest';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import { requestContextStorage } from '../src/common/request-context.storage';
import type { AppConfiguration } from '../src/config/app.config';
import { DatabaseService } from '../src/database/database.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { HoldExpirationService } from '../src/modules/inventory/hold-expiration.service';
import { InventoryInitializationService } from '../src/modules/inventory/inventory-initialization.service';
import { SandboxTestPaymentProvider } from '../src/modules/payment-providers/sandbox-test.provider';
import { BookingExpirationService } from '../src/modules/payments/booking-expiration.service';

function percentile(sortedMs: number[], p: number): number {
  if (sortedMs.length === 0) return 0;
  const idx = Math.min(
    sortedMs.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedMs.length) - 1),
  );
  return Number(sortedMs[idx]!.toFixed(2));
}

async function runControlledBurst(
  count: number,
  concurrency: number,
  fn: (i: number) => Promise<{ status: number }>,
): Promise<{
  totalRequests: number;
  successCount: number;
  errorCount: number;
  totalDurationMs: number;
  throughputRps: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
}> {
  const latencies: number[] = [];
  let successCount = 0;
  let errorCount = 0;
  let nextIdx = 0;
  const suiteStart = performance.now();

  async function worker() {
    while (nextIdx < count) {
      const i = nextIdx++;
      const t0 = performance.now();
      const res = await fn(i);
      latencies.push(performance.now() - t0);
      if (res.status >= 200 && res.status < 300) {
        successCount += 1;
      } else {
        errorCount += 1;
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const totalDurationMs = Math.max(1, performance.now() - suiteStart);
  latencies.sort((a, b) => a - b);

  return {
    totalRequests: count,
    successCount,
    errorCount,
    totalDurationMs: Number(totalDurationMs.toFixed(2)),
    throughputRps: Number(((count / totalDurationMs) * 1000).toFixed(2)),
    p50Ms: percentile(latencies, 50),
    p95Ms: percentile(latencies, 95),
    p99Ms: percentile(latencies, 99),
  };
}

describe('Phase 15 Full-System Hardening, Real-PG Concurrency, Security & Load Verification (e2e)', () => {
  let app: NestExpressApplication;
  let pgTest: PgliteTestInstance;
  let db: ScenovixDatabase;
  let dbOnline = true;
  let sandboxProvider: SandboxTestPaymentProvider;
  let holdExpirationService: HoldExpirationService;
  let bookingExpirationService: BookingExpirationService;

  let baseUrl: string;
  let adminToken: string;
  let mgr1Token: string;
  let cashier1Token: string;
  let cashier1bToken: string;
  let operator1Token: string;
  let mgr2Token: string;
  let deactivatedEmpToken: string;
  let deactivatedEmpId: string;
  const customerTokens: string[] = [];

  let branch1Id: string;
  let branch2Id: string;
  let showtimeId: string;
  let seatIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'phase15-e2e-access-secret-minimum-32-chars';
    process.env.JWT_REFRESH_SECRET = 'phase15-e2e-refresh-secret-minimum-32-chars';
    process.env.TICKET_QR_HMAC_SECRET = 'phase15-e2e-hmac-secret-minimum-32-chars';
    process.env.TICKET_QR_ENCRYPTION_SECRET = 'phase15-e2e-enc-secret-minimum-32-chars';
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
        checkHealth: async () => {
          if (!dbOnline) {
            throw new Error('Simulated DB connectivity loss');
          }
          return true;
        },
      })
      .compile();

    app = moduleFixture.createNestApplication<NestExpressApplication>();
    app.set('trust proxy', 1);
    const configService = app.get(ConfigService);
    const appCfg = configService.getOrThrow<AppConfiguration>('app');

    app.use((req: Request, res: Response, next: NextFunction) => {
      const requestId = req.get('x-request-id')?.trim() || randomUUID();
      res.setHeader('X-Request-Id', requestId);
      requestContextStorage.run({ requestId }, () => next());
    });
    app.use(helmet());
    app.use(cookieParser());
    app.enableCors({
      origin: appCfg.corsOrigins,
      credentials: true,
    });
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
    await app.listen(0);
    const addr = app.getHttpServer().address() as { port: number };
    baseUrl = `http://127.0.0.1:${addr.port}`;

    sandboxProvider = app.get(SandboxTestPaymentProvider);
    holdExpirationService = app.get(HoldExpirationService);
    bookingExpirationService = app.get(BookingExpirationService);
    const initService = app.get(InventoryInitializationService);
    const passwordService = app.get(PasswordService);
    const hash = await passwordService.hash('StrongPass!123');

    const permCodes = Object.values(PermissionCode);
    await db
      .insert(permissions)
      .values(
        permCodes.map((code) => {
          const [resource = 'system', ...rest] = code.split('.');
          return { code, resource, action: rest.join('.') || 'manage', description: code };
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
        {
          code: RoleCode.TicketOperator,
          name: 'Ticket Operator',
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

    const mgrPerms = [
      PermissionCode.BranchView,
      PermissionCode.BookingView,
      PermissionCode.TicketView,
      PermissionCode.TicketScan,
      PermissionCode.PaymentView,
      PermissionCode.PosDashboardView,
      PermissionCode.PosSalesCreate,
      PermissionCode.PosSalesView,
      PermissionCode.PosShiftsOpen,
      PermissionCode.PosShiftsClose,
      PermissionCode.PosShiftsView,
      PermissionCode.PosShiftsReconcile,
      PermissionCode.PosTerminalsView,
      PermissionCode.AnalyticsViewBranch,
      PermissionCode.AnalyticsViewRevenue,
      PermissionCode.ReportsExportBranch,
    ];
    await db.insert(rolePermissions).values(
      mgrPerms.map((code) => ({
        roleId: roleMap.get(RoleCode.BranchManager)!,
        permissionId: permMap.get(code)!,
      })),
    );

    const cashierPerms = [
      PermissionCode.PosDashboardView,
      PermissionCode.PosSalesCreate,
      PermissionCode.PosSalesView,
      PermissionCode.PosShiftsOpen,
      PermissionCode.PosShiftsView,
      PermissionCode.PosTerminalsView,
    ];
    await db.insert(rolePermissions).values(
      cashierPerms.map((code) => ({
        roleId: roleMap.get(RoleCode.Cashier)!,
        permissionId: permMap.get(code)!,
      })),
    );

    await db.insert(rolePermissions).values(
      [PermissionCode.TicketView, PermissionCode.TicketScan, PermissionCode.PosDashboardView].map(
        (code) => ({
          roleId: roleMap.get(RoleCode.TicketOperator)!,
          permissionId: permMap.get(code)!,
        }),
      ),
    );

    await db.insert(rolePermissions).values(
      [
        PermissionCode.BookingCreate,
        PermissionCode.BookingView,
        PermissionCode.BookingCancel,
        PermissionCode.PaymentView,
        PermissionCode.TicketView,
      ].map((code) => ({
        roleId: roleMap.get(RoleCode.Customer)!,
        permissionId: permMap.get(code)!,
      })),
    );

    const [b1, b2] = await db
      .insert(branches)
      .values([
        {
          name: 'Dhaka Bashundhara Phase 15',
          code: 'DHK-15',
          slug: 'dhaka-15',
          address: 'Block C',
          city: 'Dhaka',
          country: 'BD',
          openingTime: '10:00:00',
          closingTime: '23:59:00',
          timezone: 'Asia/Dhaka',
          currency: 'BDT',
          status: 'ACTIVE',
        },
        {
          name: 'Sylhet Plaza Phase 15',
          code: 'SYL-15',
          slug: 'sylhet-15',
          address: 'Zindabazar',
          city: 'Sylhet',
          country: 'BD',
          openingTime: '10:00:00',
          closingTime: '23:59:00',
          timezone: 'Asia/Dhaka',
          currency: 'BDT',
          status: 'ACTIVE',
        },
      ])
      .returning();

    branch1Id = b1!.id;
    branch2Id = b2!.id;

    await db.insert(branchSettings).values([
      {
        branchId: branch1Id,
        defaultHoldDurationSeconds: 600,
        maxSeatsPerBooking: 6,
        entryOpenMinutesBefore: 120,
        entryCloseMinutesAfterStart: 120,
      },
      {
        branchId: branch2Id,
        defaultHoldDurationSeconds: 600,
        maxSeatsPerBooking: 6,
        entryOpenMinutesBefore: 60,
        entryCloseMinutesAfterStart: 60,
      },
    ]);

    const [catReg] = await db
      .insert(seatCategories)
      .values({
        code: 'STANDARD',
        name: 'Standard',
        categoryType: 'STANDARD',
        colorHex: '#38bdf8',
        basePriceMultiplier: '1.00',
        isSellable: true,
        isActive: true,
        displayOrder: 0,
      })
      .returning();

    const [cinema1] = await db
      .insert(cinemas)
      .values({ branchId: branch1Id, name: 'Main Cineplex', code: 'C-15-1', status: 'ACTIVE' })
      .returning();

    const [screen1] = await db
      .insert(screens)
      .values({
        branchId: branch1Id,
        cinemaId: cinema1!.id,
        name: 'Hall 1',
        code: 'H-15-1',
        screenNumber: 1,
        screenType: 'STANDARD_2D',
        orientation: 'FRONT_CENTER',
        screenWidth: '16.000',
        screenHeight: '9.000',
        screenPositionConfig: { centerX: 50, centerY: 0, centerZ: 2.5, tiltDegrees: 4 },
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
        totalCapacity: 12,
        coordinateUnit: 'NORMALIZED',
        stageWidth: '100.000',
        stageDepth: '100.000',
        layoutConfig: {
          coordinateSystem: 'NORMALIZED_TOP_LEFT' as const,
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
        name: 'Center',
        sectionCode: 'CTR',
        sectionType: 'CENTER',
        displayOrder: 0,
        xPosition: '10',
        yPosition: '20',
        width: '80',
        height: '50',
      })
      .returning();

    const [rowA] = await db
      .insert(seatRows)
      .values({
        layoutVersionId: lv1!.id,
        sectionId: sec1!.id,
        rowLabel: 'A',
        rowOrder: 0,
        xPosition: '10',
        yPosition: '30',
        elevationZ: '1.0',
        seatSpacing: '5',
      })
      .returning();

    const seatValues = Array.from({ length: 12 }, (_, idx) => ({
      layoutVersionId: lv1!.id,
      sectionId: sec1!.id,
      rowId: rowA!.id,
      categoryId: catReg!.id,
      seatNumber: idx + 1,
      seatLabel: `A${idx + 1}`,
      xPosition: String(10 + idx * 7),
      yPosition: '40',
      zPosition: '1.0',
      isSellable: true,
      status: 'ACTIVE' as const,
    }));
    const insertedSeats = await db.insert(seats).values(seatValues).returning();
    seatIds = insertedSeats
      .sort((a, b) => Number(a.seatNumber) - Number(b.seatNumber))
      .map((s) => s.id);

    const [movie] = await db
      .insert(movies)
      .values({
        title: 'Phase 15 Horizon',
        slug: 'phase15-stress-film',
        description: 'Concurrency & reliability benchmark film.',
        durationMinutes: 125,
        releaseDate: '2026-11-15',
        ageRating: 'PG-13',
        language: 'English',
        status: 'NOW_SHOWING',
      })
      .returning();

    const startNow = new Date(Date.now() + 15 * 60_000);
    const [st] = await db
      .insert(showtimes)
      .values({
        movieId: movie!.id,
        branchId: branch1Id,
        screenId: screen1!.id,
        layoutVersionId: lv1!.id,
        startTime: startNow,
        endTime: new Date(startNow.getTime() + 125 * 60_000),
        turnaroundEndsAt: new Date(startNow.getTime() + 145 * 60_000),
        turnaroundMinutes: 20,
        language: 'English',
        basePrice: '500.00',
        pricingCurrency: 'BDT',
        status: 'PUBLISHED',
        publishedAt: new Date(),
      })
      .returning();

    showtimeId = st!.id;
    await initService.initializeForShowtime(showtimeId);

    const [term1] = await db
      .insert(posTerminals)
      .values({
        branchId: branch1Id,
        terminalCode: 'POS-15-01',
        name: 'Counter 15-A',
        isActive: true,
        printerConfig: { paperWidth: '80mm' },
      })
      .returning();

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

    const login = async (
      email: string,
      portal: 'customer' | 'employee' | 'admin',
      clientIp = '198.51.100.1',
    ) => {
      const res = await request(app.getHttpServer())
        .post(`/api/v1/auth/${portal}/login`)
        .set('X-Forwarded-For', clientIp)
        .send({ identifier: email, password: 'StrongPass!123' })
        .expect(200);
      return res.body.data.accessToken as string;
    };

    await createUser('super15@scenovix.test', 'Super Admin', RoleCode.SuperAdmin, 'SUPER_ADMIN');
    await createUser(
      'mgr15a@scenovix.test',
      'Branch Mgr1',
      RoleCode.BranchManager,
      'EMPLOYEE',
      branch1Id,
    );
    await createUser(
      'cashier15a@scenovix.test',
      'Cashier A',
      RoleCode.Cashier,
      'EMPLOYEE',
      branch1Id,
    );
    await createUser(
      'cashier15b@scenovix.test',
      'Cashier B',
      RoleCode.Cashier,
      'EMPLOYEE',
      branch1Id,
    );
    await createUser(
      'gate15@scenovix.test',
      'Gate Op',
      RoleCode.TicketOperator,
      'EMPLOYEE',
      branch1Id,
    );
    await createUser(
      'mgr15b@scenovix.test',
      'Branch Mgr2',
      RoleCode.BranchManager,
      'EMPLOYEE',
      branch2Id,
    );
    deactivatedEmpId = await createUser(
      'fired15@scenovix.test',
      'Fired Cashier',
      RoleCode.Cashier,
      'EMPLOYEE',
      branch1Id,
    );

    adminToken = await login('super15@scenovix.test', 'admin');
    mgr1Token = await login('mgr15a@scenovix.test', 'employee');
    cashier1Token = await login('cashier15a@scenovix.test', 'employee');
    cashier1bToken = await login('cashier15b@scenovix.test', 'employee');
    operator1Token = await login('gate15@scenovix.test', 'employee');
    mgr2Token = await login('mgr15b@scenovix.test', 'employee');
    deactivatedEmpToken = await login('fired15@scenovix.test', 'employee');

    for (let i = 0; i < 12; i += 1) {
      const email = `cust15-${i}@scenovix.test`;
      await createUser(email, `Cust ${i}`, RoleCode.Customer, 'CUSTOMER');
      customerTokens.push(await login(email, 'customer', `198.51.100.${20 + i}`));
    }

    // Open active POS shift for cashier A to support POS flows if needed
    await request(app.getHttpServer())
      .post('/api/v1/pos/shifts/open')
      .set('Authorization', `Bearer ${cashier1Token}`)
      .send({ terminalId: term1!.id, openingCashBalance: '500.00' })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
    await pgTest.close();
  });

  it('1. guarantees zero double-holds and atomic multi-seat rollback under 12-worker parallel contention & cross-channel races', async () => {
    const targetSeat1 = seatIds[0]!;
    const holdResults = await Promise.all(
      customerTokens.map((token, idx) =>
        request(app.getHttpServer())
          .post(`/api/v1/customer/showtimes/${showtimeId}/holds`)
          .set('Authorization', `Bearer ${token}`)
          .set('Idempotency-Key', `race-s1-${idx}-${randomUUID()}`)
          .send({ seatIds: [targetSeat1] }),
      ),
    );

    const createdHolds = holdResults.filter((r) => r.status === 201);
    const conflictHolds = holdResults.filter((r) => r.status === 409);
    expect(createdHolds).toHaveLength(1);
    expect(conflictHolds).toHaveLength(11);

    const activeSeat1Holds = await db
      .select()
      .from(seatHolds)
      .where(
        and(
          eq(seatHolds.showtimeId, showtimeId),
          eq(seatHolds.seatId, targetSeat1),
          eq(seatHolds.status, 'ACTIVE'),
        ),
      );
    expect(activeSeat1Holds).toHaveLength(1);

    // Cross-channel race: Customer vs Cashier A vs Cashier B on seatIds[1]
    const targetSeat2 = seatIds[1]!;
    const [custWinOrLose, posA, posB] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/customer/showtimes/${showtimeId}/holds`)
        .set('Authorization', `Bearer ${customerTokens[1]!}`)
        .set('Idempotency-Key', randomUUID())
        .send({ seatIds: [targetSeat2] }),
      request(app.getHttpServer())
        .post(`/api/v1/pos/showtimes/${showtimeId}/holds`)
        .set('Authorization', `Bearer ${cashier1Token}`)
        .set('Idempotency-Key', randomUUID())
        .send({ seatIds: [targetSeat2] }),
      request(app.getHttpServer())
        .post(`/api/v1/pos/showtimes/${showtimeId}/holds`)
        .set('Authorization', `Bearer ${cashier1bToken}`)
        .set('Idempotency-Key', randomUUID())
        .send({ seatIds: [targetSeat2] }),
    ]);

    const crossSuccesses = [custWinOrLose, posA, posB].filter((r) => r.status === 201);
    expect(crossSuccesses).toHaveLength(1);

    // Multi-seat atomic rollback: [seatIds[2], targetSeat2(already held)] must leave seatIds[2] AVAILABLE
    const partialAttempt = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${showtimeId}/holds`)
      .set('Authorization', `Bearer ${customerTokens[2]!}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[2]!, targetSeat2] });
    expect(partialAttempt.status).toBe(409);

    const [seat3State] = await db
      .select()
      .from(showtimeSeats)
      .where(and(eq(showtimeSeats.showtimeId, showtimeId), eq(showtimeSeats.seatId, seatIds[2]!)));
    expect(seat3State!.status).toBe('AVAILABLE');
  });

  it('2. prevents duplicate bookings, duplicate captures/tickets under 10x webhook flood, and allows strictly 1 check-in across 10 parallel scanners', async () => {
    // Hold seatIds[3] & seatIds[4] cleanly
    const holdRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${showtimeId}/holds`)
      .set('Authorization', `Bearer ${customerTokens[3]!}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[3]!, seatIds[4]!] })
      .expect(201);

    const holdGroupId = holdRes.body.data.holdGroupId as string;

    // Duplicate booking requests sharing exact Idempotency-Key
    const bookingIdem = randomUUID();
    const bookPromises = Array.from({ length: 5 }, () =>
      request(app.getHttpServer())
        .post('/api/v1/customer/bookings')
        .set('Authorization', `Bearer ${customerTokens[3]!}`)
        .set('Idempotency-Key', bookingIdem)
        .send({ holdGroupId, showtimeId }),
    );
    const bookResponses = await Promise.all(bookPromises);
    const createdIds = new Set(
      bookResponses.filter((r) => r.status === 201 || r.status === 200).map((r) => r.body.data.id),
    );
    expect(createdIds.size).toBe(1);
    const bookingId = Array.from(createdIds)[0] as string;

    // Initiate sandbox payment
    const payInit = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingId}/payment`)
      .set('Authorization', `Bearer ${customerTokens[3]!}`)
      .set('Idempotency-Key', randomUUID())
      .send({ paymentMethod: 'CARD' })
      .expect(201);

    const paymentId = payInit.body.data.paymentId as string;
    const providerReference = payInit.body.data.providerReference as string;
    const webhookPayload = {
      eventId: `phase15-evt-${providerReference}`,
      providerReference,
      status: 'VALID',
      valId: `phase15-val-${providerReference}`,
    };
    const sig = sandboxProvider.signWebhookPayload(webhookPayload);

    // 10 parallel identical signed webhooks racing simultaneously!
    const webhookResults = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app.getHttpServer())
          .post('/api/v1/payments/webhooks/sandbox_test')
          .set('x-scenovix-signature', sig)
          .send(webhookPayload),
      ),
    );
    expect(webhookResults.every((r) => r.status === 200)).toBe(true);
    const processedCount = webhookResults.filter(
      (r) => r.body.data.duplicate === false && r.body.data.verified === true,
    ).length;
    expect(processedCount).toBe(1);

    const webhookEvents = await db
      .select()
      .from(paymentWebhookEvents)
      .where(eq(paymentWebhookEvents.eventKey, webhookPayload.eventId));
    expect(webhookEvents).toHaveLength(1);

    const captures = await db
      .select()
      .from(paymentTransactions)
      .where(
        and(
          eq(paymentTransactions.paymentId, paymentId),
          eq(paymentTransactions.transactionType, 'CAPTURE'),
        ),
      );
    expect(captures).toHaveLength(1);

    const issuedTickets = await db.select().from(tickets).where(eq(tickets.bookingId, bookingId));
    expect(issuedTickets).toHaveLength(2);

    // Fetch QR payload for ticket 0 and run 10 parallel scanners racing to check in!
    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/customer/tickets/${issuedTickets[0]!.id}`)
      .set('Authorization', `Bearer ${customerTokens[3]!}`)
      .expect(200);
    const qrPayload = detailRes.body.data.qrPayload as string;

    const scanRaces = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        request(app.getHttpServer())
          .post('/api/v1/pos/tickets/verify')
          .set('Authorization', `Bearer ${idx % 2 === 0 ? operator1Token : mgr1Token}`)
          .send({ qrTokenOrUrl: qrPayload, branchId: branch1Id }),
      ),
    );
    expect(scanRaces.every((r) => r.status === 200)).toBe(true);
    const validScans = scanRaces.filter((r) => r.body.data.resultCode === 'VALID');
    const duplicateScans = scanRaces.filter((r) => r.body.data.resultCode === 'ALREADY_CHECKED_IN');
    expect(validScans).toHaveLength(1);
    expect(duplicateScans).toHaveLength(9);

    const checkinRows = await db
      .select()
      .from(ticketCheckins)
      .where(eq(ticketCheckins.ticketId, issuedTickets[0]!.id));
    expect(checkinRows).toHaveLength(1);
  });

  it('3. reconciles hold extension vs expiration race and booking payment vs expiration sweep without inventory corruption', async () => {
    // Hold seatIds[5] and backdate expiresAt, then race extend against expiration sweep
    const holdRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${showtimeId}/holds`)
      .set('Authorization', `Bearer ${customerTokens[4]!}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[5]!] })
      .expect(201);
    const hgId = holdRes.body.data.holdGroupId as string;

    await db
      .update(seatHolds)
      .set({
        createdAt: new Date(Date.now() - 60_000),
        expiresAt: new Date(Date.now() - 5000),
      })
      .where(eq(seatHolds.holdGroupId, hgId));

    await Promise.all([
      holdExpirationService.expireOverdueHolds(),
      request(app.getHttpServer())
        .post(`/api/v1/customer/holds/${hgId}/extend`)
        .set('Authorization', `Bearer ${customerTokens[4]!}`)
        .send({}),
    ]);

    const [seat5] = await db
      .select()
      .from(showtimeSeats)
      .where(and(eq(showtimeSeats.showtimeId, showtimeId), eq(showtimeSeats.seatId, seatIds[5]!)));
    expect(['AVAILABLE', 'HELD']).toContain(seat5!.status);

    // Booking payment vs BookingExpirationService race on seatIds[6]
    const h2 = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${showtimeId}/holds`)
      .set('Authorization', `Bearer ${customerTokens[5]!}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[6]!] })
      .expect(201);

    const b2 = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${customerTokens[5]!}`)
      .set('Idempotency-Key', randomUUID())
      .send({ holdGroupId: h2.body.data.holdGroupId, showtimeId })
      .expect(201);

    const p2 = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${b2.body.data.id}/payment`)
      .set('Authorization', `Bearer ${customerTokens[5]!}`)
      .set('Idempotency-Key', randomUUID())
      .send({ paymentMethod: 'CARD' })
      .expect(201);

    await db
      .update(bookings)
      .set({
        createdAt: new Date(Date.now() - 60_000),
        expiresAt: new Date(Date.now() - 5000),
      })
      .where(eq(bookings.id, b2.body.data.id));

    await Promise.all([
      bookingExpirationService.expireOverdueBookings(),
      request(app.getHttpServer())
        .post(`/api/v1/customer/bookings/${b2.body.data.id}/payment/verify`)
        .set('Authorization', `Bearer ${customerTokens[5]!}`)
        .send({
          paymentId: p2.body.data.paymentId,
          simulatedOutcome: 'SUCCESS',
        }),
    ]);

    const [finalBooking] = await db.select().from(bookings).where(eq(bookings.id, b2.body.data.id));
    const [finalSeat6] = await db
      .select()
      .from(showtimeSeats)
      .where(and(eq(showtimeSeats.showtimeId, showtimeId), eq(showtimeSeats.seatId, seatIds[6]!)));

    if (finalBooking!.status === 'CONFIRMED') {
      expect(finalSeat6!.status).toBe('SOLD');
    } else {
      expect(finalBooking!.status).toBe('EXPIRED');
      expect(finalSeat6!.status).toBe('AVAILABLE');
    }
  });

  it('4. enforces RBAC, deactivation revocation, upload/SSRF validation, webhook signature, readiness health & Socket auth', async () => {
    // Health readiness verifies live DB and degrades cleanly to 503
    const readyRes = await request(app.getHttpServer()).get('/api/v1/health/ready').expect(200);
    expect(readyRes.body.status).toBe('ready');
    expect(readyRes.headers['x-request-id']).toBeTruthy();

    dbOnline = false;
    await request(app.getHttpServer()).get('/api/v1/health/ready').expect(503);
    dbOnline = true;

    // RateLimitGuard honors trust proxy IP isolation & blocks >5 requests from single IP
    for (let i = 0; i < 5; i += 1) {
      await request(app.getHttpServer())
        .post('/api/v1/auth/forgot-password')
        .set('X-Forwarded-For', '203.0.113.77')
        .send({ email: 'nobody@scenovix.test' });
    }
    const blockedRes = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .set('X-Forwarded-For', '203.0.113.77')
      .send({ email: 'nobody@scenovix.test' })
      .expect(429);
    expect(blockedRes.headers['retry-after']).toBeTruthy();

    // Customer & Cashier blocked from admin routes; cross-branch blocked
    await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${customerTokens[0]!}`)
      .expect(403);
    await request(app.getHttpServer())
      .get('/api/v1/pos/analytics/overview')
      .set('Authorization', `Bearer ${cashier1Token}`)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/v1/pos/tickets/scan-logs?branchId=${branch1Id}`)
      .set('Authorization', `Bearer ${mgr2Token}`)
      .expect(403);

    // Employee deactivation immediately revokes access
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/employees/${deactivatedEmpId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'INACTIVE', reason: 'Phase 15 audit check' })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/pos/dashboard')
      .set('Authorization', `Bearer ${deactivatedEmpToken}`)
      .expect(401);

    // Tampered webhook rejected with 401 and audited
    await request(app.getHttpServer())
      .post('/api/v1/payments/webhooks/sandbox_test')
      .set('x-scenovix-signature', 'invalid-signature')
      .send({ eventId: 'tampered', providerReference: 'nope', status: 'VALID' })
      .expect(401);

    const sigAudits = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'PAYMENT_WEBHOOK_INVALID_SIGNATURE'));
    expect(sigAudits.length).toBeGreaterThanOrEqual(1);

    // Path traversal & spoofed PNG script payload rejected
    await request(app.getHttpServer())
      .get('/api/v1/public/media/..%2F..%2Fetc%2Fpasswd')
      .expect(404);
    await request(app.getHttpServer())
      .post('/api/v1/admin/movies/media/upload')
      .set('Authorization', `Bearer ${adminToken}`)
      .attach('file', Buffer.from('<html><script>alert(1)</script></html>'), {
        filename: 'evil.png',
        contentType: 'image/png',
      })
      .expect(400);

    // Socket.IO query-string token rejected cleanly
    const rejectedUrlSocket: ClientSocket = io(`${baseUrl}/realtime`, {
      query: { token: customerTokens[0]! },
      transports: ['websocket'],
      autoConnect: true,
    });
    const authErr = await new Promise<{ message: string }>((resolve) => {
      rejectedUrlSocket.once('auth.error', (err) => resolve(err));
    });
    expect(authErr.message).toContain('query strings');
    rejectedUrlSocket.disconnect();
  });

  it('5. measures controlled concurrent API load latency (p50, p95, p99, throughput) with 0% error rate', async () => {
    const catalogueStats = await runControlledBurst(40, 8, () =>
      request(app.getHttpServer()).get('/api/v1/public/movies'),
    );
    const seatMapStats = await runControlledBurst(40, 8, () =>
      request(app.getHttpServer()).get(`/api/v1/public/showtimes/${showtimeId}/seats`),
    );
    const analyticsStats = await runControlledBurst(25, 5, () =>
      request(app.getHttpServer())
        .get('/api/v1/admin/analytics/overview?preset=7d')
        .set('Authorization', `Bearer ${adminToken}`),
    );
    const notificationsStats = await runControlledBurst(40, 8, () =>
      request(app.getHttpServer())
        .get('/api/v1/notifications')
        .set('Authorization', `Bearer ${customerTokens[0]!}`),
    );

    process.stdout.write(
      `PHASE15_LOAD_BENCHMARK ${JSON.stringify({
        catalogueStats,
        seatMapStats,
        analyticsStats,
        notificationsStats,
      })}\n`,
    );

    expect(catalogueStats.errorCount).toBe(0);
    expect(seatMapStats.errorCount).toBe(0);
    expect(analyticsStats.errorCount).toBe(0);
    expect(notificationsStats.errorCount).toBe(0);
  });
});
