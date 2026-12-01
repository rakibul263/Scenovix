import { randomUUID } from 'node:crypto';

import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  and,
  auditLogs,
  branchEmployees,
  branches,
  branchSettings,
  cashierShifts,
  cinemas,
  discounts,
  eq,
  movies,
  permissions,
  posReceiptPrints,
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
  showtimeSeats,
  userCredentials,
  userProfiles,
  userRoles,
  users,
} from '@scenovix/database';
import { createPgliteTestInstance, type PgliteTestInstance } from '@scenovix/database/testing';
import { PermissionCode, PosErrorCode, RoleCode } from '@scenovix/shared';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import type { AppConfiguration } from '../src/config/app.config';
import { DatabaseService } from '../src/database/database.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { InventoryInitializationService } from '../src/modules/inventory/inventory-initialization.service';

describe('Phase 11 Multi-Branch POS Operations, Cashier Shifts, Counter Sales & Reports (e2e)', () => {
  let app: INestApplication<App>;
  let pgTest: PgliteTestInstance;
  let db: ScenovixDatabase;

  let br1CashierToken: string;
  let br1ManagerToken: string;
  let br2CashierToken: string;
  let customerToken: string;

  let branch1Id: string;
  let branch2Id: string;
  let showtime1Id: string;
  let showtime2Id: string;
  let br1Terminal1Id: string;
  let br1Terminal2Id: string;
  let br2Terminal1Id: string;
  let seatIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'phase11-e2e-access-secret-minimum-32-chars';
    process.env.JWT_REFRESH_SECRET = 'phase11-e2e-refresh-secret-minimum-32-chars';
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

    const initService = app.get(InventoryInitializationService);
    const passwordService = app.get(PasswordService);
    const hash = await passwordService.hash('StrongPass!123');

    const permCodes = Object.values(PermissionCode);
    await db
      .insert(permissions)
      .values(
        permCodes.map((code) => {
          const [resource = 'system', ...rest] = code.split('.');
          return {
            code,
            resource,
            action: rest.join('.') || 'manage',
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
        {
          code: RoleCode.BranchSupervisor,
          name: 'Branch Supervisor',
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

    await db.insert(rolePermissions).values([
      ...[
        PermissionCode.BranchView,
        PermissionCode.CinemaView,
        PermissionCode.SeatingView,
        PermissionCode.MovieView,
        PermissionCode.BookingCreate,
        PermissionCode.BookingView,
        PermissionCode.BookingCancel,
        PermissionCode.TicketSell,
        PermissionCode.TicketView,
        PermissionCode.PaymentView,
        PermissionCode.PaymentRefund,
        PermissionCode.ReportView,
        PermissionCode.PosDashboardView,
        PermissionCode.PosSalesCreate,
        PermissionCode.PosSalesView,
        PermissionCode.PosSalesCancel,
        PermissionCode.PosReceiptsPrint,
        PermissionCode.PosReceiptsReprint,
        PermissionCode.PosShiftsOpen,
        PermissionCode.PosShiftsClose,
        PermissionCode.PosShiftsView,
        PermissionCode.PosShiftsReconcile,
        PermissionCode.PosShiftsApprove,
        PermissionCode.PosTerminalsView,
        PermissionCode.PosTerminalsManage,
        PermissionCode.PosReportsView,
        PermissionCode.PosRefundsCreate,
        PermissionCode.PosRefundsApprove,
      ].map((code) => ({
        roleId: roleMap.get(RoleCode.BranchManager)!,
        permissionId: permMap.get(code)!,
      })),
      ...[
        PermissionCode.BranchView,
        PermissionCode.CinemaView,
        PermissionCode.SeatingView,
        PermissionCode.MovieView,
        PermissionCode.BookingCreate,
        PermissionCode.BookingView,
        PermissionCode.TicketSell,
        PermissionCode.TicketView,
        PermissionCode.PaymentView,
        PermissionCode.PosDashboardView,
        PermissionCode.PosSalesCreate,
        PermissionCode.PosSalesView,
        PermissionCode.PosSalesCancel,
        PermissionCode.PosReceiptsPrint,
        PermissionCode.PosShiftsOpen,
        PermissionCode.PosShiftsClose,
        PermissionCode.PosShiftsView,
        PermissionCode.PosTerminalsView,
      ].map((code) => ({
        roleId: roleMap.get(RoleCode.Cashier)!,
        permissionId: permMap.get(code)!,
      })),
      ...[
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
    ]);

    const insertedBranches = await db
      .insert(branches)
      .values([
        {
          name: 'Dhaka Gulshan Cineplex',
          code: 'DHK-11',
          slug: 'dhaka-gulshan-11',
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
          code: 'NYC-11',
          slug: 'manhattan-annex-11',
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

    await db.insert(branchSettings).values([
      {
        branchId: branch1Id,
        defaultHoldDurationSeconds: 600,
        maxSeatsPerBooking: 6,
        taxRatePercent: '10.00',
        serviceFeeAmount: '20.00',
      },
      {
        branchId: branch2Id,
        defaultHoldDurationSeconds: 600,
        maxSeatsPerBooking: 6,
        taxRatePercent: '0.00',
        serviceFeeAmount: '0.00',
      },
    ]);

    const [t1, t2, t3] = await db
      .insert(posTerminals)
      .values([
        {
          branchId: branch1Id,
          terminalCode: 'POS-DHK-01',
          name: 'Dhaka Counter 1',
          printerConfig: { paperWidth: '80mm', footerNote: 'Thank you Dhaka guests!' },
        },
        {
          branchId: branch1Id,
          terminalCode: 'POS-DHK-02',
          name: 'Dhaka Counter 2',
          printerConfig: { paperWidth: '58mm' },
        },
        {
          branchId: branch2Id,
          terminalCode: 'POS-NYC-01',
          name: 'Manhattan Counter 1',
          printerConfig: { paperWidth: '80mm' },
        },
      ])
      .returning();

    br1Terminal1Id = t1!.id;
    br1Terminal2Id = t2!.id;
    br2Terminal1Id = t3!.id;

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
        {
          branchId: branch1Id,
          name: 'Starlight Dhaka',
          code: 'STL-11',
          status: 'ACTIVE',
        },
        {
          branchId: branch2Id,
          name: 'Manhattan Screen',
          code: 'MNH-11',
          status: 'ACTIVE',
        },
      ])
      .returning();

    const [screen1, screen2] = await db
      .insert(screens)
      .values([
        {
          branchId: branch1Id,
          cinemaId: cinema1!.id,
          name: 'IMAX 1',
          code: 'SCR-11A',
          screenNumber: 1,
          screenType: 'IMAX',
          orientation: 'FRONT_CENTER',
          screenWidth: '20.000',
          screenHeight: '10.000',
          screenPositionConfig: { centerX: 50, centerY: 0, centerZ: 3, tiltDegrees: 5 },
          defaultTurnaroundMinutes: 20,
          status: 'ACTIVE',
        },
        {
          branchId: branch2Id,
          cinemaId: cinema2!.id,
          name: 'Hall B',
          code: 'SCR-11B',
          screenNumber: 1,
          screenType: 'STANDARD_2D',
          orientation: 'FRONT_CENTER',
          screenWidth: '14.000',
          screenHeight: '8.000',
          screenPositionConfig: { centerX: 50, centerY: 0, centerZ: 2.5, tiltDegrees: 3 },
          defaultTurnaroundMinutes: 20,
          status: 'ACTIVE',
        },
      ])
      .returning();

    const [lv1, lv2] = await db
      .insert(screenLayoutVersions)
      .values([
        {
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
        },
        {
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
        },
      ])
      .returning();

    const [sec1, sec2] = await db
      .insert(seatingSections)
      .values([
        {
          layoutVersionId: lv1!.id,
          name: 'Orchestra',
          sectionCode: 'ORCH',
          sectionType: 'CENTER',
          displayOrder: 0,
          xPosition: '10',
          yPosition: '20',
          width: '80',
          height: '50',
        },
        {
          layoutVersionId: lv2!.id,
          name: 'Main',
          sectionCode: 'MAIN',
          sectionType: 'CENTER',
          displayOrder: 0,
          xPosition: '10',
          yPosition: '20',
          width: '80',
          height: '50',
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
          xPosition: '20',
          yPosition: '30',
          elevationZ: '1.0',
          seatSpacing: '5',
        },
        {
          layoutVersionId: lv2!.id,
          sectionId: sec2!.id,
          rowLabel: 'A',
          rowOrder: 0,
          xPosition: '20',
          yPosition: '30',
          elevationZ: '1.0',
          seatSpacing: '5',
        },
      ])
      .returning();

    const insertedSeats = await db
      .insert(seats)
      .values(
        [1, 2, 3, 4, 5, 6].map((num) => ({
          layoutVersionId: lv1!.id,
          sectionId: sec1!.id,
          rowId: row1!.id,
          seatNumber: num,
          seatLabel: `A${num}`,
          categoryId: catReg!.id,
          xPosition: String(15 + num * 10),
          yPosition: '35',
          zPosition: '1.0',
          isSellable: true,
          status: 'ACTIVE' as const,
        })),
      )
      .returning();
    seatIds = insertedSeats.map((s) => s.id);

    await db.insert(seats).values(
      [1, 2].map((num) => ({
        layoutVersionId: lv2!.id,
        sectionId: sec2!.id,
        rowId: row2!.id,
        seatNumber: num,
        seatLabel: `B${num}`,
        categoryId: catReg!.id,
        xPosition: String(15 + num * 10),
        yPosition: '35',
        zPosition: '1.0',
        isSellable: true,
        status: 'ACTIVE' as const,
      })),
    );

    const [movie] = await db
      .insert(movies)
      .values({
        title: 'Orbital Encore',
        slug: 'orbital-encore-p11',
        description: 'Phase 11 POS test screening.',
        durationMinutes: 120,
        releaseDate: '2026-11-01',
        ageRating: 'PG-13',
        language: 'English',
        status: 'NOW_SHOWING',
      })
      .returning();

    const futureStart = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const futureEnd = new Date(futureStart.getTime() + 120 * 60_000);
    const turnaround = new Date(futureEnd.getTime() + 20 * 60_000);

    const [st1, st2] = await db
      .insert(showtimes)
      .values([
        {
          movieId: movie!.id,
          branchId: branch1Id,
          screenId: screen1!.id,
          layoutVersionId: lv1!.id,
          startTime: futureStart,
          endTime: futureEnd,
          turnaroundEndsAt: turnaround,
          turnaroundMinutes: 20,
          language: 'English',
          basePrice: '400.00',
          pricingCurrency: 'BDT',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
        {
          movieId: movie!.id,
          branchId: branch2Id,
          screenId: screen2!.id,
          layoutVersionId: lv2!.id,
          startTime: futureStart,
          endTime: futureEnd,
          turnaroundEndsAt: turnaround,
          turnaroundMinutes: 20,
          language: 'English',
          basePrice: '15.00',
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

    // Non-per-user-limited walk-in promo
    await db.insert(discounts).values({
      code: 'WALKIN50',
      name: 'Walk-in Counter Discount',
      branchId: branch1Id,
      discountType: 'FIXED',
      discountValue: '50.00',
      minBookingAmount: '100.00',
      usageLimit: 10,
      validFrom: new Date(Date.now() - 86_400_000),
      validUntil: new Date(Date.now() + 7 * 86_400_000),
      isActive: true,
    });

    const createUser = async (
      email: string,
      displayName: string,
      roleCode: RoleCode,
      userType: 'CUSTOMER' | 'EMPLOYEE',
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

    await createUser(
      'cashier.br1@scenovix.test',
      'Jordan Cashier',
      RoleCode.Cashier,
      'EMPLOYEE',
      branch1Id,
    );
    await createUser(
      'manager.br1@scenovix.test',
      'Alex Manager',
      RoleCode.BranchManager,
      'EMPLOYEE',
      branch1Id,
    );
    await createUser(
      'cashier.br2@scenovix.test',
      'Oliver NYC',
      RoleCode.Cashier,
      'EMPLOYEE',
      branch2Id,
    );
    await createUser('guest.online@scenovix.test', 'Online Guest', RoleCode.Customer, 'CUSTOMER');

    const login = async (endpoint: string, identifier: string) => {
      const res = await request(app.getHttpServer())
        .post(endpoint)
        .send({ identifier, password: 'StrongPass!123' });
      expect(res.status).toBe(200);
      return res.body.data.accessToken as string;
    };

    br1CashierToken = await login('/api/v1/auth/employee/login', 'cashier.br1@scenovix.test');
    br1ManagerToken = await login('/api/v1/auth/employee/login', 'manager.br1@scenovix.test');
    br2CashierToken = await login('/api/v1/auth/employee/login', 'cashier.br2@scenovix.test');
    customerToken = await login('/api/v1/auth/customer/login', 'guest.online@scenovix.test');
  });

  afterAll(async () => {
    await app?.close();
    await pgTest?.close();
  });

  it('1. enforces branch isolation and rejects POS sales without an open shift or on another branch terminal', async () => {
    // Cross-branch showtime and terminal access must fail strictly
    const crossShowtimeRes = await request(app.getHttpServer())
      .get(`/api/v1/pos/showtimes/${showtime2Id}/seats`)
      .set('Authorization', `Bearer ${br1CashierToken}`);
    expect(crossShowtimeRes.status).toBe(403);

    const crossShiftOpen = await request(app.getHttpServer())
      .post('/api/v1/pos/shifts/open')
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .send({
        terminalId: br2Terminal1Id,
        openingCashBalance: '100.00',
      });
    expect(crossShiftOpen.status).toBe(403);

    // Hold a seat in Branch 1 without opening a shift -> creating sale must fail cleanly
    const holdRes = await request(app.getHttpServer())
      .post(`/api/v1/pos/showtimes/${showtime1Id}/holds`)
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[0]!] });
    expect(holdRes.status).toBe(201);
    const holdGroupId = holdRes.body.data.holdGroupId as string;

    const saleWithoutShift = await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        holdGroupId,
        showtimeId: showtime1Id,
        terminalId: br1Terminal1Id,
        paymentMethod: 'CASH',
        amountTendered: '500.00',
      });
    expect(saleWithoutShift.status).toBe(409);
    expect(saleWithoutShift.body.error).toBe(PosErrorCode.ShiftRequired);

    // Release temporary hold
    await request(app.getHttpServer())
      .delete(`/api/v1/pos/holds/${holdGroupId}`)
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .set('Idempotency-Key', randomUUID());

    // Branch 2 cashier sees only Branch 2 showtimes
    const br2Showtimes = await request(app.getHttpServer())
      .get('/api/v1/pos/showtimes')
      .set('Authorization', `Bearer ${br2CashierToken}`);
    expect(br2Showtimes.status).toBe(200);
    expect(br2Showtimes.body.data.branchId).toBe(branch2Id);
    expect(br2Showtimes.body.data.showtimes.map((s: { id: string }) => s.id)).toEqual([
      showtime2Id,
    ]);
  });

  it('2. runs cash shift open, counter cash sale with promo & change, shared online collision block, idempotency, receipt print & reprint RBAC', async () => {
    // Open shift for Branch 1 Cashier
    const openShiftRes = await request(app.getHttpServer())
      .post('/api/v1/pos/shifts/open')
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .send({
        terminalId: br1Terminal1Id,
        openingCashBalance: '100.00',
        openingNotes: 'Morning counter float',
      });
    expect(openShiftRes.status).toBe(201);
    const shiftId = openShiftRes.body.data.id as string;

    // Duplicate concurrent shift by same cashier rejected
    const dupShiftRes = await request(app.getHttpServer())
      .post('/api/v1/pos/shifts/open')
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .send({
        terminalId: br1Terminal2Id,
        openingCashBalance: '50.00',
      });
    expect(dupShiftRes.status).toBe(409);

    // Hold Seat A1 at POS -> Online customer CANNOT hold A1 simultaneously
    const holdRes = await request(app.getHttpServer())
      .post(`/api/v1/pos/showtimes/${showtime1Id}/holds`)
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[0]!] });
    expect(holdRes.status).toBe(201);
    const holdGroupId = holdRes.body.data.holdGroupId as string;

    const onlineConflict = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${showtime1Id}/holds`)
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[0]!] });
    expect(onlineConflict.status).toBe(409);

    // Quote with walk-in promo: 400.00 - 50.00 = 350.00 + 20.00 fee = 370.00 + 10% tax (37.00) = 407.00 BDT
    const quoteRes = await request(app.getHttpServer())
      .post('/api/v1/pos/sales/quote')
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .send({ holdGroupId, showtimeId: showtime1Id, promoCode: 'WALKIN50' });
    expect(quoteRes.status).toBe(200);
    expect(quoteRes.body.data.breakdown.totalAmount).toBe('407.00');

    // Insufficient cash tender rejected
    const underTender = await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        holdGroupId,
        showtimeId: showtime1Id,
        terminalId: br1Terminal1Id,
        paymentMethod: 'CASH',
        amountTendered: '400.00',
        promoCode: 'WALKIN50',
      });
    expect(underTender.status).toBe(400);
    expect(underTender.body.error).toBe(PosErrorCode.InsufficientCashTendered);

    // Complete Cash Sale with 500.00 tendered -> 93.00 change
    const saleIdemKey = randomUUID();
    const saleRes = await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .set('Idempotency-Key', saleIdemKey)
      .send({
        holdGroupId,
        showtimeId: showtime1Id,
        terminalId: br1Terminal1Id,
        paymentMethod: 'CASH',
        amountTendered: '500.00',
        promoCode: 'WALKIN50',
        customerName: 'Walk-in Rahim',
      });
    expect(saleRes.status).toBe(201);
    const bookingId = saleRes.body.data.sale.id as string;
    expect(saleRes.body.data.sale.status).toBe('CONFIRMED');
    expect(saleRes.body.data.sale.channel).toBe('POS');
    expect(saleRes.body.data.amountTendered).toBe('500.00');
    expect(saleRes.body.data.changeGiven).toBe('93.00');
    expect(saleRes.body.data.activeShift.cashSalesTotal).toBe('407.00');
    expect(saleRes.body.data.activeShift.expectedCashInDrawer).toBe('507.00');

    // Replay same Idempotency-Key -> returns same booking without double charging shift drawer
    const replayRes = await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .set('Idempotency-Key', saleIdemKey)
      .send({
        holdGroupId,
        showtimeId: showtime1Id,
        terminalId: br1Terminal1Id,
        paymentMethod: 'CASH',
        amountTendered: '500.00',
        promoCode: 'WALKIN50',
        customerName: 'Walk-in Rahim',
      });
    expect(replayRes.status).toBe(201);
    expect(replayRes.body.data.sale.id).toBe(bookingId);
    expect(replayRes.body.data.activeShift.cashSalesTotal).toBe('407.00');

    // Verify showtime_seat A1 is now SOLD in DB and customer cannot steal it
    const [seatA1] = await db
      .select()
      .from(showtimeSeats)
      .where(and(eq(showtimeSeats.showtimeId, showtime1Id), eq(showtimeSeats.seatId, seatIds[0]!)));
    expect(seatA1!.status).toBe('SOLD');

    // Customer holds A2 online -> POS Cashier CANNOT steal A2
    const custHoldRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${showtime1Id}/holds`)
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[1]!] });
    expect(custHoldRes.status).toBe(201);

    const posStealA2 = await request(app.getHttpServer())
      .post(`/api/v1/pos/showtimes/${showtime1Id}/holds`)
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[1]!] });
    expect(posStealA2.status).toBe(409);

    // Receipt print copy #1 by Cashier allowed
    const print1 = await request(app.getHttpServer())
      .post(`/api/v1/pos/receipts/${bookingId}/print`)
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .send({ paperWidth: '80mm' });
    expect(print1.status).toBe(200);
    expect(print1.body.data.printCount).toBe(1);

    // Reprint copy #2 by Cashier BLOCKED (403) without PosReceiptsReprint
    const reprintCashier = await request(app.getHttpServer())
      .post(`/api/v1/pos/receipts/${bookingId}/print`)
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .send({ paperWidth: '80mm', isReprint: true, reason: 'Paper jam' });
    expect(reprintCashier.status).toBe(403);

    // Reprint copy #2 by Branch Manager ALLOWED & audited
    const reprintManager = await request(app.getHttpServer())
      .post(`/api/v1/pos/receipts/${bookingId}/print`)
      .set('Authorization', `Bearer ${br1ManagerToken}`)
      .send({ paperWidth: '80mm', isReprint: true, reason: 'Approved paper jam reprint' });
    expect(reprintManager.status).toBe(200);
    expect(reprintManager.body.data.printCount).toBe(2);

    const printLogs = await db
      .select()
      .from(posReceiptPrints)
      .where(eq(posReceiptPrints.bookingId, bookingId));
    expect(printLogs).toHaveLength(2);

    const audits = await db.select().from(auditLogs).where(eq(auditLogs.resourceId, bookingId));
    expect(audits.some((a) => a.action === 'POS_RECEIPT_REPRINTED')).toBe(true);

    // Cleanly record shift cash drop (-50.00 -> expected 457.00)
    const dropRes = await request(app.getHttpServer())
      .post(`/api/v1/pos/shifts/${shiftId}/adjustments`)
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .send({ adjustmentType: 'SAFE_DROP', amount: '50.00', reason: 'Mid-shift safe drop' });
    expect(dropRes.status).toBe(201);
    expect(dropRes.body.data.expectedCashInDrawer).toBe('457.00');
  });

  it('3. handles non-cash POS card sale via Sandbox provider, cash refund drawer accounting, variance reconciliation approval & branch CSV report', async () => {
    // Non-cash CARD POS sale on seat A3 (400 + 20 fee = 420 + 10% tax = 462.00)
    const holdA3 = await request(app.getHttpServer())
      .post(`/api/v1/pos/showtimes/${showtime1Id}/holds`)
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[2]!] });
    expect(holdA3.status).toBe(201);

    const cardSaleRes = await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        holdGroupId: holdA3.body.data.holdGroupId,
        showtimeId: showtime1Id,
        terminalId: br1Terminal1Id,
        paymentMethod: 'CARD',
      });
    expect(cardSaleRes.status).toBe(201);
    expect(cardSaleRes.body.data.paymentActionRequired).toBe(true);
    const cardBookingId = cardSaleRes.body.data.sale.id as string;

    const verifyCard = await request(app.getHttpServer())
      .post(`/api/v1/pos/sales/${cardBookingId}/verify-payment`)
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .send({ simulatedOutcome: 'SUCCESS' });
    expect(verifyCard.status).toBe(200);
    expect(verifyCard.body.data.verification.verified).toBe(true);
    expect(verifyCard.body.data.sale.status).toBe('CONFIRMED');

    // Refund the earlier cash booking (A1 = 407.00) by Branch Manager -> restores A1 AVAILABLE & records cashRefundsTotal = 407.00 on active drawer!
    const salesList = await request(app.getHttpServer())
      .get('/api/v1/pos/sales?paymentMethod=CASH')
      .set('Authorization', `Bearer ${br1ManagerToken}`);
    expect(salesList.status).toBe(200);
    const cashBookingId = salesList.body.data.items[0].bookingId as string;

    // Cashier cannot refund without pos.refunds.create
    const cashierRefundAttempt = await request(app.getHttpServer())
      .post(`/api/v1/pos/sales/${cashBookingId}/refund`)
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ reason: 'Unauthorized attempt' });
    expect(cashierRefundAttempt.status).toBe(403);

    // Manager processes cash refund
    const mgrRefund = await request(app.getHttpServer())
      .post(`/api/v1/pos/sales/${cashBookingId}/refund`)
      .set('Authorization', `Bearer ${br1ManagerToken}`)
      .set('Idempotency-Key', randomUUID())
      .send({ reason: 'Customer unable to attend screening' });
    expect(mgrRefund.status).toBe(201);
    expect(mgrRefund.body.data.status).toBe('SUCCEEDED');

    // Seat A1 restored to AVAILABLE immediately
    const [restoredA1] = await db
      .select()
      .from(showtimeSeats)
      .where(and(eq(showtimeSeats.showtimeId, showtime1Id), eq(showtimeSeats.seatId, seatIds[0]!)));
    expect(restoredA1!.status).toBe('AVAILABLE');

    // Expected drawer is now: 100.00 + 407.00 - 407.00 - 50.00 = 50.00 BDT (plus 462.00 cardSalesTotal)
    const activeRes = await request(app.getHttpServer())
      .get('/api/v1/pos/shifts/active')
      .set('Authorization', `Bearer ${br1CashierToken}`);
    expect(activeRes.status).toBe(200);
    const activeShift = activeRes.body.data.shift;
    expect(activeShift.cardSalesTotal).toBe('462.00');
    expect(activeShift.cashRefundsTotal).toBe('407.00');
    expect(activeShift.expectedCashInDrawer).toBe('50.00');

    // Close shift with SHORT variance (counted 45.00 vs expected 50.00 -> diff -5.00 -> PENDING_APPROVAL)
    const closeRes = await request(app.getHttpServer())
      .post(`/api/v1/pos/shifts/${activeShift.id}/close`)
      .set('Authorization', `Bearer ${br1CashierToken}`)
      .send({
        closingCashBalance: '45.00',
        closingNotes: 'Missing 5 BDT coin bundle',
      });
    expect(closeRes.status).toBe(200);
    expect(closeRes.body.data.status).toBe('CLOSED');
    expect(closeRes.body.data.approvalStatus).toBe('PENDING_APPROVAL');
    expect(closeRes.body.data.reconciliation.status).toBe('SHORT');
    expect(closeRes.body.data.reconciliation.difference).toBe('-5.00');

    // Branch Manager approves variance (separate user!)
    const approveRes = await request(app.getHttpServer())
      .post(`/api/v1/pos/shifts/${activeShift.id}/approve`)
      .set('Authorization', `Bearer ${br1ManagerToken}`)
      .send({ decision: 'APPROVED', notes: 'Verified minor till discrepancy' });
    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('RECONCILED');
    expect(approveRes.body.data.approvalStatus).toBe('APPROVED');

    // Reports & CSV export
    const reportRes = await request(app.getHttpServer())
      .get('/api/v1/pos/reports')
      .set('Authorization', `Bearer ${br1ManagerToken}`);
    expect(reportRes.status).toBe(200);
    expect(reportRes.body.data.branchId).toBe(branch1Id);
    expect(reportRes.body.data.summary.totalGrossSales).toBe('869.00');
    expect(reportRes.body.data.summary.totalRefundsAmount).toBe('407.00');
    expect(reportRes.body.data.summary.totalNetSales).toBe('462.00');

    const csvRes = await request(app.getHttpServer())
      .get('/api/v1/pos/reports/export')
      .set('Authorization', `Bearer ${br1ManagerToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
    expect(csvRes.text).toContain('Orbital Encore');
    expect(csvRes.text).toContain('RECONCILIATION');

    const [finalShift] = await db
      .select()
      .from(cashierShifts)
      .where(eq(cashierShifts.id, activeShift.id));
    expect(finalShift!.status).toBe('RECONCILED');
  });
});
