import { randomUUID } from 'node:crypto';

import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  auditLogs,
  branchEmployees,
  branches,
  branchSettings,
  cinemas,
  eq,
  movies,
  permissions,
  posTerminals,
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
import { InventoryInitializationService } from '../src/modules/inventory/inventory-initialization.service';
import { SandboxTestPaymentProvider } from '../src/modules/payment-providers/sandbox-test.provider';

describe('Phase 14 Analytics, BI Financial Reconciliation, Isolation & Multi-Format Exports (e2e)', () => {
  let app: INestApplication<App>;
  let pgTest: PgliteTestInstance;
  let db: ScenovixDatabase;
  let sandboxProvider: SandboxTestPaymentProvider;

  let adminToken: string;
  let mgr1Token: string;
  let cashier1Token: string;
  let cust1Token: string;
  let operator1Token: string;

  let branch1Id: string;
  let branch2Id: string;
  let terminal1Id: string;
  let showtime1Id: string;
  let showtime2Id: string;
  let b1Seats: string[] = [];
  let b2Seats: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'phase14-e2e-access-secret-minimum-32-chars';
    process.env.JWT_REFRESH_SECRET = 'phase14-e2e-refresh-secret-minimum-32-chars';
    process.env.TICKET_QR_HMAC_SECRET = 'phase14-e2e-hmac-secret-minimum-32-chars';
    process.env.TICKET_QR_ENCRYPTION_SECRET = 'phase14-e2e-enc-secret-minimum-32-chars';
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
      PermissionCode.PaymentRefund,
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
      PermissionCode.AnalyticsViewPayments,
      PermissionCode.AnalyticsViewRefunds,
      PermissionCode.AnalyticsViewCashiers,
      PermissionCode.AnalyticsViewCheckins,
      PermissionCode.ReportsExportBranch,
    ];
    await db.insert(rolePermissions).values(
      mgrPerms.map((code) => ({
        roleId: roleMap.get(RoleCode.BranchManager)!,
        permissionId: permMap.get(code)!,
      })),
    );

    const cashierPerms = [
      PermissionCode.SeatingView,
      PermissionCode.BookingView,
      PermissionCode.TicketSell,
      PermissionCode.TicketView,
      PermissionCode.PosDashboardView,
      PermissionCode.PosSalesCreate,
      PermissionCode.PosSalesView,
      PermissionCode.PosShiftsOpen,
      PermissionCode.PosShiftsClose,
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
      [PermissionCode.TicketScan, PermissionCode.TicketView].map((code) => ({
        roleId: roleMap.get(RoleCode.TicketOperator)!,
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
        PermissionCode.TicketView,
      ].map((code) => ({
        roleId: roleMap.get(RoleCode.Customer)!,
        permissionId: permMap.get(code)!,
      })),
    );

    const insertedBranches = await db
      .insert(branches)
      .values([
        {
          name: 'Dhaka Gulshan BI',
          code: 'DHK-14',
          slug: 'dhaka-gulshan-14',
          address: 'Gulshan 2',
          city: 'Dhaka',
          country: 'BD',
          openingTime: '10:00:00',
          closingTime: '23:59:00',
          timezone: 'Asia/Dhaka',
          currency: 'BDT',
          status: 'ACTIVE',
        },
        {
          name: 'Manhattan Flagship BI',
          code: 'NYC-14',
          slug: 'manhattan-flagship-14',
          address: 'Broadway',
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

    await db.insert(branchSettings).values([
      {
        branchId: branch1Id,
        defaultHoldDurationSeconds: 600,
        maxSeatsPerBooking: 6,
        entryOpenMinutesBefore: 60,
        entryCloseMinutesAfterStart: 60,
        metadata: {
          cancellationPolicy: { allowCustomerCancellation: true, cancellationCutoffMinutes: 0 },
        },
      },
      {
        branchId: branch2Id,
        defaultHoldDurationSeconds: 600,
        maxSeatsPerBooking: 6,
        entryOpenMinutesBefore: 60,
        entryCloseMinutesAfterStart: 60,
        metadata: {
          cancellationPolicy: { allowCustomerCancellation: true, cancellationCutoffMinutes: 0 },
        },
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

    const [cinema1, cinema2] = await db
      .insert(cinemas)
      .values([
        { branchId: branch1Id, name: 'Dhaka Main', code: 'C-14-1', status: 'ACTIVE' },
        { branchId: branch2Id, name: 'NYC Main', code: 'C-14-2', status: 'ACTIVE' },
      ])
      .returning();

    const [screen1, screen2] = await db
      .insert(screens)
      .values([
        {
          branchId: branch1Id,
          cinemaId: cinema1!.id,
          name: 'Hall 1',
          code: 'SCR-14-1',
          screenNumber: 1,
          screenType: 'STANDARD_2D',
          orientation: 'FRONT_CENTER',
          screenWidth: '16.000',
          screenHeight: '9.000',
          screenPositionConfig: { centerX: 50, centerY: 0, centerZ: 2.5, tiltDegrees: 4 },
          defaultTurnaroundMinutes: 20,
          status: 'ACTIVE',
        },
        {
          branchId: branch2Id,
          cinemaId: cinema2!.id,
          name: 'Broadway IMAX',
          code: 'SCR-14-2',
          screenNumber: 1,
          screenType: 'IMAX',
          orientation: 'FRONT_CENTER',
          screenWidth: '20.000',
          screenHeight: '11.000',
          screenPositionConfig: { centerX: 50, centerY: 0, centerZ: 3, tiltDegrees: 5 },
          defaultTurnaroundMinutes: 20,
          status: 'ACTIVE',
        },
      ])
      .returning();

    const [lv1, lv1DraftNewer, lv2] = await db
      .insert(screenLayoutVersions)
      .values([
        {
          screenId: screen1!.id,
          versionNumber: 1,
          name: 'v1 Published',
          status: 'PUBLISHED',
          isCurrentPublished: true,
          totalCapacity: 4,
          coordinateUnit: 'NORMALIZED',
          stageWidth: '100.000',
          stageDepth: '100.000',
          layoutConfig: {
            coordinateSystem: 'NORMALIZED_TOP_LEFT' as const,
            viewerEyeHeight: 1.15,
            rowTierRise: 0.35,
            screenElevationZ: 2.2,
          },
        },
        {
          // Newer draft layout with 99 capacity MUST NOT affect historical showtime1 occupancy
          screenId: screen1!.id,
          versionNumber: 2,
          name: 'v2 Future Draft',
          status: 'DRAFT',
          isCurrentPublished: false,
          totalCapacity: 99,
          coordinateUnit: 'NORMALIZED',
          stageWidth: '100.000',
          stageDepth: '100.000',
          layoutConfig: {
            coordinateSystem: 'NORMALIZED_TOP_LEFT' as const,
            viewerEyeHeight: 1.15,
            rowTierRise: 0.35,
            screenElevationZ: 2.2,
          },
        },
        {
          screenId: screen2!.id,
          versionNumber: 1,
          name: 'NYC v1',
          status: 'PUBLISHED',
          isCurrentPublished: true,
          totalCapacity: 2,
          coordinateUnit: 'NORMALIZED',
          stageWidth: '100.000',
          stageDepth: '100.000',
          layoutConfig: {
            coordinateSystem: 'NORMALIZED_TOP_LEFT' as const,
            viewerEyeHeight: 1.15,
            rowTierRise: 0.35,
            screenElevationZ: 2.2,
          },
        },
      ])
      .returning();
    expect(lv1DraftNewer).toBeDefined();

    const [sec1, sec2] = await db
      .insert(seatingSections)
      .values([
        {
          layoutVersionId: lv1!.id,
          name: 'Center',
          sectionCode: 'CTR',
          sectionType: 'CENTER',
          displayOrder: 0,
          xPosition: '0',
          yPosition: '20',
          width: '100',
          height: '60',
        },
        {
          layoutVersionId: lv2!.id,
          name: 'Center',
          sectionCode: 'CTR',
          sectionType: 'CENTER',
          displayOrder: 0,
          xPosition: '0',
          yPosition: '20',
          width: '100',
          height: '60',
        },
      ])
      .returning();

    const [row1, row2] = await db
      .insert(seatRows)
      .values([
        {
          layoutVersionId: lv1!.id,
          sectionId: sec1!.id,
          rowLabel: 'A',
          rowOrder: 0,
          seatSpacing: '8',
          rowSpacing: '8',
          xPosition: '15',
          yPosition: '30',
        },
        {
          layoutVersionId: lv2!.id,
          sectionId: sec2!.id,
          rowLabel: 'B',
          rowOrder: 0,
          seatSpacing: '8',
          rowSpacing: '8',
          xPosition: '15',
          yPosition: '30',
        },
      ])
      .returning();

    const insertedB1Seats = await db
      .insert(seats)
      .values(
        [1, 2, 3, 4].map((n) => ({
          layoutVersionId: lv1!.id,
          sectionId: sec1!.id,
          rowId: row1!.id,
          categoryId: catReg!.id,
          seatNumber: n,
          seatLabel: `A${n}`,
          xPosition: String(10 + n * 12),
          yPosition: '30',
          zPosition: '1.0',
          isSellable: true,
          status: 'ACTIVE' as const,
        })),
      )
      .returning();
    b1Seats = insertedB1Seats.map((s) => s.id);

    const insertedB2Seats = await db
      .insert(seats)
      .values(
        [1, 2].map((n) => ({
          layoutVersionId: lv2!.id,
          sectionId: sec2!.id,
          rowId: row2!.id,
          categoryId: catReg!.id,
          seatNumber: n,
          seatLabel: `B${n}`,
          xPosition: String(10 + n * 15),
          yPosition: '30',
          zPosition: '1.0',
          isSellable: true,
          status: 'ACTIVE' as const,
        })),
      )
      .returning();
    b2Seats = insertedB2Seats.map((s) => s.id);

    const [movie1] = await db
      .insert(movies)
      .values({
        title: 'Quantum Premiere',
        slug: 'quantum-premiere-14',
        description: 'Phase 14 analytics blockbuster.',
        durationMinutes: 120,
        releaseDate: '2026-01-01',
        language: 'English',
        status: 'NOW_SHOWING',
      })
      .returning();

    const nowMs = Date.now();
    const [st1, st2] = await db
      .insert(showtimes)
      .values([
        {
          movieId: movie1!.id,
          branchId: branch1Id,
          screenId: screen1!.id,
          layoutVersionId: lv1!.id,
          startTime: new Date(nowMs + 15 * 60_000),
          endTime: new Date(nowMs + 135 * 60_000),
          turnaroundEndsAt: new Date(nowMs + 155 * 60_000),
          turnaroundMinutes: 20,
          language: 'English',
          basePrice: '500.00',
          pricingCurrency: 'BDT',
          status: 'PUBLISHED',
        },
        {
          movieId: movie1!.id,
          branchId: branch2Id,
          screenId: screen2!.id,
          layoutVersionId: lv2!.id,
          startTime: new Date(nowMs + 20 * 60_000),
          endTime: new Date(nowMs + 140 * 60_000),
          turnaroundEndsAt: new Date(nowMs + 160 * 60_000),
          turnaroundMinutes: 20,
          language: 'English',
          basePrice: '20.00',
          pricingCurrency: 'USD',
          status: 'PUBLISHED',
        },
      ])
      .returning();
    showtime1Id = st1!.id;
    showtime2Id = st2!.id;

    await initService.initializeWithinExecutor(db, showtime1Id);
    await initService.initializeWithinExecutor(db, showtime2Id);

    const [term1] = await db
      .insert(posTerminals)
      .values({
        branchId: branch1Id,
        terminalCode: 'POS-14-01',
        name: 'Counter 1',
        isActive: true,
      })
      .returning();
    terminal1Id = term1!.id;

    const createTestUser = async (params: {
      email: string;
      name: string;
      roleCode: RoleCode;
      branchId?: string;
      empCode?: string;
    }) => {
      const [u] = await db
        .insert(users)
        .values({ email: params.email, status: 'ACTIVE', emailVerifiedAt: new Date() })
        .returning();
      await db.insert(userCredentials).values({ userId: u!.id, passwordHash: hash });
      await db.insert(userProfiles).values({
        userId: u!.id,
        firstName: params.name.split(' ')[0] ?? 'Test',
        lastName: params.name.split(' ')[1] ?? 'User',
        displayName: params.name,
      });
      await db.insert(userRoles).values({
        userId: u!.id,
        roleId: roleMap.get(params.roleCode)!,
        branchId: params.branchId ?? null,
      });
      if (params.branchId && params.empCode) {
        await db.insert(branchEmployees).values({
          userId: u!.id,
          branchId: params.branchId,
          employeeCode: params.empCode,
          employeeStatus: 'ACTIVE',
        });
      }
      return u!.id;
    };

    await createTestUser({
      email: 'admin14@scenovix.local',
      name: 'Super Admin',
      roleCode: RoleCode.SuperAdmin,
    });
    await createTestUser({
      email: 'mgr1-14@scenovix.local',
      name: 'Dhaka Manager',
      roleCode: RoleCode.BranchManager,
      branchId: branch1Id,
      empCode: 'MGR-14-1',
    });
    await createTestUser({
      email: 'cashier14@scenovix.local',
      name: 'Dhaka Cashier',
      roleCode: RoleCode.Cashier,
      branchId: branch1Id,
      empCode: 'CSH-14-1',
    });
    await createTestUser({
      email: 'op14@scenovix.local',
      name: 'Gate Operator',
      roleCode: RoleCode.TicketOperator,
      branchId: branch1Id,
      empCode: 'OP-14-1',
    });
    await createTestUser({
      email: 'cust14@scenovix.local',
      name: 'Customer Fourteen',
      roleCode: RoleCode.Customer,
    });

    const login = async (endpoint: string, identifier: string) => {
      const res = await request(app.getHttpServer())
        .post(endpoint)
        .send({ identifier, password: 'StrongPass!123' })
        .expect(200);
      return res.body.data.accessToken as string;
    };

    adminToken = await login('/api/v1/auth/admin/login', 'admin14@scenovix.local');
    mgr1Token = await login('/api/v1/auth/employee/login', 'mgr1-14@scenovix.local');
    cashier1Token = await login('/api/v1/auth/employee/login', 'cashier14@scenovix.local');
    operator1Token = await login('/api/v1/auth/employee/login', 'op14@scenovix.local');
    cust1Token = await login('/api/v1/auth/customer/login', 'cust14@scenovix.local');
  });

  afterAll(async () => {
    await app.close();
    await pgTest.close();
  });

  it('1. generates authoritative multi-currency financial, occupancy, funnel, cashier variance & check-in analytics accurately', async () => {
    // 1. Confirmed ONLINE booking on Branch 1 (1 seat @ 500 BDT + fee/tax) + check-in
    const holdOnline1 = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${showtime1Id}/holds`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [b1Seats[0]!] })
      .expect(201);

    const bookOnline1 = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ holdGroupId: holdOnline1.body.data.holdGroupId, showtimeId: showtime1Id })
      .expect(201);
    const b1OnlineTotal = bookOnline1.body.data.totalAmount as string;

    const payOnline1 = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookOnline1.body.data.id}/payment`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ paymentMethod: 'CARD' })
      .expect(201);
    sandboxProvider.setTestSessionOutcome(payOnline1.body.data.providerReference, {
      status: 'PAID',
    });
    await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookOnline1.body.data.id}/payment/verify`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ paymentId: payOnline1.body.data.paymentId })
      .expect(200);

    // Check in ticket 1 + record 1 invalid scan log
    const tListRes = await request(app.getHttpServer())
      .get(`/api/v1/customer/tickets/booking/${bookOnline1.body.data.id}`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/pos/tickets/verify')
      .set('Authorization', `Bearer ${operator1Token}`)
      .send({ qrTokenOrUrl: tListRes.body.data.tickets[0].qrPayload, branchId: branch1Id })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/pos/tickets/verify')
      .set('Authorization', `Bearer ${operator1Token}`)
      .send({ qrTokenOrUrl: 'tampered_qr_token_invalid_value_1234', branchId: branch1Id })
      .expect(200);

    // 2. Pending ONLINE booking on Branch 1 -> cancelled (must NEVER be counted in gross revenue, ONLY funnel!)
    const holdCancelled = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${showtime1Id}/holds`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [b1Seats[1]!] })
      .expect(201);
    const bookCancelled = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ holdGroupId: holdCancelled.body.data.holdGroupId, showtimeId: showtime1Id })
      .expect(201);
    await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookCancelled.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ reason: 'Changed mind before payment' })
      .expect(200);

    // 3. Cashier shift + POS CASH sale on Branch 1 (seat 3 @ 500 BDT) + Close shift SHORT by 50 BDT
    const shiftRes = await request(app.getHttpServer())
      .post('/api/v1/pos/shifts/open')
      .set('Authorization', `Bearer ${cashier1Token}`)
      .send({ terminalId: terminal1Id, openingCashBalance: '500.00' })
      .expect(201);
    const shiftId = shiftRes.body.data.id as string;

    const holdPos = await request(app.getHttpServer())
      .post(`/api/v1/pos/showtimes/${showtime1Id}/holds`)
      .set('Authorization', `Bearer ${cashier1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [b1Seats[2]!] })
      .expect(201);
    const salePos = await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${cashier1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        holdGroupId: holdPos.body.data.holdGroupId,
        showtimeId: showtime1Id,
        terminalId: terminal1Id,
        paymentMethod: 'CASH',
        amountTendered: '1000.00',
        customerName: 'Walk-in Guest',
      })
      .expect(201);
    const b1PosTotal = salePos.body.data.sale.totalAmount as string;

    // Close shift with 50.00 BDT shortage -> expected = 500 + b1PosTotal, actual = expected - 50
    const expectedCashNum = 500 + Number(b1PosTotal);
    await request(app.getHttpServer())
      .post(`/api/v1/pos/shifts/${shiftId}/close`)
      .set('Authorization', `Bearer ${cashier1Token}`)
      .send({
        closingCashBalance: (expectedCashNum - 50).toFixed(2),
        closingNotes: 'Drawer variance test',
      })
      .expect(200);

    // 4. Online USD booking on Branch 2 + Full refund with formula-like malicious reason `=SUM(A1)`
    const holdUsd = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${showtime2Id}/holds`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [b2Seats[0]!] })
      .expect(201);
    const bookUsd = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ holdGroupId: holdUsd.body.data.holdGroupId, showtimeId: showtime2Id })
      .expect(201);
    const payUsd = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookUsd.body.data.id}/payment`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ paymentMethod: 'CARD' })
      .expect(201);
    sandboxProvider.setTestSessionOutcome(payUsd.body.data.providerReference, { status: 'PAID' });
    await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookUsd.body.data.id}/payment/verify`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ paymentId: payUsd.body.data.paymentId })
      .expect(200);
    await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookUsd.body.data.id}/refunds`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ reason: '=SUM(1+1) formula test' })
      .expect(201);

    // Verify Global Super Admin Analytics separates BDT and USD cleanly!
    const globalOverview = await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/overview?preset=today')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    const bdtTotals = globalOverview.body.data.totalsByCurrency.find(
      (c: { currency: string }) => c.currency === 'BDT',
    );
    const usdTotals = globalOverview.body.data.totalsByCurrency.find(
      (c: { currency: string }) => c.currency === 'USD',
    );
    const expectedBdtGross = (Number(b1OnlineTotal) + Number(b1PosTotal)).toFixed(2);
    expect(bdtTotals.grossRevenue).toBe(expectedBdtGross);
    expect(bdtTotals.settledRefundsAmount).toBe('0.00');
    expect(bdtTotals.netRevenue).toBe(expectedBdtGross);
    expect(bdtTotals.settledBookings).toBe(2);
    expect(usdTotals.settledBookings).toBe(1);
    expect(usdTotals.netRevenue).toBe('0.00'); // Fully refunded!

    // Verify Branch 1 POS Analytics strictly isolates to Branch 1 & uses historical layout capacity 4 (NOT draft 99)
    const branchOverview = await request(app.getHttpServer())
      .get('/api/v1/pos/analytics/overview?preset=today')
      .set('Authorization', `Bearer ${mgr1Token}`)
      .expect(200);
    expect(branchOverview.body.data.branchId).toBe(branch1Id);
    expect(branchOverview.body.data.totalsByCurrency).toHaveLength(1);
    expect(branchOverview.body.data.totalsByCurrency[0].grossRevenue).toBe(expectedBdtGross);

    const showtimesRes = await request(app.getHttpServer())
      .get('/api/v1/pos/analytics/showtimes?preset=today')
      .set('Authorization', `Bearer ${mgr1Token}`)
      .expect(200);
    expect(showtimesRes.body.data[0].sellableCapacity).toBe(4);
    expect(showtimesRes.body.data[0].soldSeats).toBe(2);
    expect(showtimesRes.body.data[0].occupancyRatePct).toBe('50.00');

    // Booking funnel excludes cancelled from confirmed revenue and reflects exact initiation vs confirmation counts
    const funnelRes = await request(app.getHttpServer())
      .get('/api/v1/pos/analytics/bookings?preset=today')
      .set('Authorization', `Bearer ${mgr1Token}`)
      .expect(200);
    expect(funnelRes.body.data.initiatedCount).toBe(3);
    expect(funnelRes.body.data.confirmedCount).toBe(2);
    expect(funnelRes.body.data.cancelledCount).toBe(1);

    // Cashier performance reports exact -50.00 SHORT variance & 1 pending approval
    const cashiersRes = await request(app.getHttpServer())
      .get('/api/v1/pos/analytics/cashiers?preset=today')
      .set('Authorization', `Bearer ${mgr1Token}`)
      .expect(200);
    expect(cashiersRes.body.data[0].varianceTotal).toBe('-50.00');
    expect(cashiersRes.body.data[0].shortShiftsCount).toBe(1);

    // Check-In analytics: 2 issued/eligible on Branch 1 (1 online + 1 POS), 1 checked in -> 50.00%
    const checkinsRes = await request(app.getHttpServer())
      .get('/api/v1/pos/analytics/checkins?preset=today')
      .set('Authorization', `Bearer ${mgr1Token}`)
      .expect(200);
    expect(checkinsRes.body.data.issuedEligibleCount).toBe(2);
    expect(checkinsRes.body.data.checkedInCount).toBe(1);
    expect(checkinsRes.body.data.checkInRatePct).toBe('50.00');
    expect(checkinsRes.body.data.rejectedScanCount).toBe(1);
  });

  it('2. enforces RBAC and strict branch isolation, exports formula-safe CSV / XLSX / PDF, and logs audit trail', async () => {
    // Cashier cannot view branch analytics
    await request(app.getHttpServer())
      .get('/api/v1/pos/analytics/overview')
      .set('Authorization', `Bearer ${cashier1Token}`)
      .expect(403);

    // Branch Manager cannot access Super Admin global analytics or another branch's data
    await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/overview')
      .set('Authorization', `Bearer ${mgr1Token}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/pos/analytics/overview?branchId=${branch2Id}`)
      .set('Authorization', `Bearer ${mgr1Token}`)
      .expect(403);

    await request(app.getHttpServer())
      .get(`/api/v1/pos/analytics/export?branchId=${branch2Id}&format=csv`)
      .set('Authorization', `Bearer ${mgr1Token}`)
      .expect(403);

    // CSV export neutralizes formula injection `=SUM` -> `'=SUM`
    const csvRes = await request(app.getHttpServer())
      .get('/api/v1/admin/reports/export?format=csv&dataset=refunds&preset=today')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain("'=SUM(1+1) formula test");

    // XLSX export returns genuine Office Open XML ZIP archive (`PK` signature)
    const xlsxRes = await request(app.getHttpServer())
      .get('/api/v1/admin/reports/export?format=xlsx&dataset=branches&preset=today')
      .set('Authorization', `Bearer ${adminToken}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(xlsxRes.headers['content-type']).toContain('spreadsheetml');
    expect((xlsxRes.body as Buffer).slice(0, 2).toString('utf8')).toBe('PK');

    // PDF export returns valid `%PDF-` document for Branch Manager
    const pdfRes = await request(app.getHttpServer())
      .get('/api/v1/pos/analytics/export?format=pdf&dataset=overview&preset=today')
      .set('Authorization', `Bearer ${mgr1Token}`)
      .buffer(true)
      .parse((res, cb) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect((pdfRes.body as Buffer).slice(0, 5).toString('utf8')).toBe('%PDF-');

    // Verify audit logs recorded report exports
    const exportAudits = await db
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'ANALYTICS_REPORT_EXPORTED'));
    expect(exportAudits.length).toBeGreaterThanOrEqual(3);
  });
});
