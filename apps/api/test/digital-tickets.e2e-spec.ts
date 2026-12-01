import { randomUUID } from 'node:crypto';

import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  and,
  branchEmployees,
  branches,
  branchSettings,
  cinemas,
  eq,
  movies,
  notifications,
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
  ticketCheckins,
  tickets,
  ticketScanLogs,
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

describe('Phase 12 Digital Tickets, QR Security & Atomic Cinema Entry Check-In (e2e)', () => {
  let app: INestApplication<App>;
  let pgTest: PgliteTestInstance;
  let db: ScenovixDatabase;
  let sandboxProvider: SandboxTestPaymentProvider;

  let adminToken: string;
  let mgr1Token: string;
  let cashier1Token: string;
  let operator1Token: string;
  let mgr2Token: string;
  let cust1Token: string;
  let cust2Token: string;

  let branch1Id: string;
  let branch2Id: string;
  let terminal1Id: string;
  let showtimeFutureId: string;
  let showtimeEligibleId: string;
  let seatFutureIds: string[] = [];
  let seatEligibleIds: string[] = [];

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'phase12-e2e-access-secret-minimum-32-chars';
    process.env.JWT_REFRESH_SECRET = 'phase12-e2e-refresh-secret-minimum-32-chars';
    process.env.TICKET_QR_HMAC_SECRET = 'phase12-e2e-hmac-secret-minimum-32-chars';
    process.env.TICKET_QR_ENCRYPTION_SECRET = 'phase12-e2e-enc-secret-minimum-32-chars';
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
      PermissionCode.PaymentView,
      PermissionCode.PaymentRefund,
      PermissionCode.BookingView,
      PermissionCode.TicketView,
      PermissionCode.TicketScan,
      PermissionCode.TicketVoid,
      PermissionCode.TicketHistoryView,
      PermissionCode.SettingsView,
      PermissionCode.SettingsManage,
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
      PermissionCode.TicketScan,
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

    const operatorPerms = [
      PermissionCode.TicketScan,
      PermissionCode.TicketView,
      PermissionCode.TicketHistoryView,
    ];
    await db.insert(rolePermissions).values(
      operatorPerms.map((code) => ({
        roleId: roleMap.get(RoleCode.TicketOperator)!,
        permissionId: permMap.get(code)!,
      })),
    );

    const custPerms = [
      PermissionCode.MovieView,
      PermissionCode.CinemaView,
      PermissionCode.SeatingView,
      PermissionCode.BookingCreate,
      PermissionCode.BookingView,
      PermissionCode.BookingCancel,
      PermissionCode.TicketView,
    ];
    await db.insert(rolePermissions).values(
      custPerms.map((code) => ({
        roleId: roleMap.get(RoleCode.Customer)!,
        permissionId: permMap.get(code)!,
      })),
    );

    const insertedBranches = await db
      .insert(branches)
      .values([
        {
          name: 'Dhaka Bashundhara Plex',
          code: 'DHK-12',
          slug: 'dhaka-bashundhara-12',
          address: 'Bashundhara R/A',
          city: 'Dhaka',
          country: 'BD',
          openingTime: '10:00:00',
          closingTime: '23:59:00',
          timezone: 'Asia/Dhaka',
          currency: 'BDT',
          status: 'ACTIVE',
        },
        {
          name: 'Chittagong Marine Plex',
          code: 'CGP-12',
          slug: 'chittagong-marine-12',
          address: 'Marine Drive',
          city: 'Chattogram',
          country: 'BD',
          openingTime: '10:00:00',
          closingTime: '23:59:00',
          timezone: 'Asia/Dhaka',
          currency: 'BDT',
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
        entryOpenMinutesBefore: 45,
        entryCloseMinutesAfterStart: 45,
        entryInstructions: 'Arrive 15 minutes before trailers; keep QR screen brightness high.',
        metadata: {
          cancellationPolicy: {
            allowCustomerCancellation: true,
            cancellationCutoffMinutes: 0,
          },
        },
      },
      {
        branchId: branch2Id,
        defaultHoldDurationSeconds: 600,
        maxSeatsPerBooking: 6,
        entryOpenMinutesBefore: 30,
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
      .values({ branchId: branch1Id, name: 'Starlight Main', code: 'C-12-1', status: 'ACTIVE' })
      .returning();

    const [screenFuture, screenEligible] = await db
      .insert(screens)
      .values([
        {
          branchId: branch1Id,
          cinemaId: cinema1!.id,
          name: 'IMAX Future',
          code: 'SCR-FUT',
          screenNumber: 1,
          screenType: 'IMAX',
          orientation: 'FRONT_CENTER',
          screenWidth: '20.000',
          screenHeight: '11.000',
          screenPositionConfig: { centerX: 50, centerY: 0, centerZ: 3, tiltDegrees: 5 },
          defaultTurnaroundMinutes: 20,
          status: 'ACTIVE',
        },
        {
          branchId: branch1Id,
          cinemaId: cinema1!.id,
          name: 'Hall Entry Ready',
          code: 'SCR-ELG',
          screenNumber: 2,
          screenType: 'STANDARD_2D',
          orientation: 'FRONT_CENTER',
          screenWidth: '16.000',
          screenHeight: '9.000',
          screenPositionConfig: { centerX: 50, centerY: 0, centerZ: 2.5, tiltDegrees: 4 },
          defaultTurnaroundMinutes: 20,
          status: 'ACTIVE',
        },
      ])
      .returning();

    const [lvFuture, lvEligible] = await db
      .insert(screenLayoutVersions)
      .values([
        {
          screenId: screenFuture!.id,
          versionNumber: 1,
          name: 'v1',
          status: 'PUBLISHED',
          isCurrentPublished: true,
          totalCapacity: 5,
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
        },
        {
          screenId: screenEligible!.id,
          versionNumber: 1,
          name: 'v1',
          status: 'PUBLISHED',
          isCurrentPublished: true,
          totalCapacity: 5,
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
        },
      ])
      .returning();

    const [secFut, secElg] = await db
      .insert(seatingSections)
      .values([
        {
          layoutVersionId: lvFuture!.id,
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
          layoutVersionId: lvEligible!.id,
          name: 'Orchestra',
          sectionCode: 'ORCH',
          sectionType: 'CENTER',
          displayOrder: 0,
          xPosition: '10',
          yPosition: '20',
          width: '80',
          height: '50',
        },
      ])
      .returning();

    const [rowFut, rowElg] = await db
      .insert(seatRows)
      .values([
        {
          layoutVersionId: lvFuture!.id,
          sectionId: secFut!.id,
          rowLabel: 'A',
          rowOrder: 0,
          xPosition: '20',
          yPosition: '30',
          elevationZ: '1.0',
          seatSpacing: '5',
        },
        {
          layoutVersionId: lvEligible!.id,
          sectionId: secElg!.id,
          rowLabel: 'B',
          rowOrder: 0,
          xPosition: '20',
          yPosition: '30',
          elevationZ: '1.0',
          seatSpacing: '5',
        },
      ])
      .returning();

    const fSeats = await db
      .insert(seats)
      .values(
        [1, 2, 3, 4, 5].map((n) => ({
          layoutVersionId: lvFuture!.id,
          sectionId: secFut!.id,
          rowId: rowFut!.id,
          seatNumber: n,
          seatLabel: `A${n}`,
          categoryId: catReg!.id,
          xPosition: String(15 + n * 10),
          yPosition: '40',
          zPosition: '1.0',
          isSellable: true,
          status: 'ACTIVE' as const,
        })),
      )
      .returning();
    seatFutureIds = fSeats.map((s) => s.id);

    const eSeats = await db
      .insert(seats)
      .values(
        [1, 2, 3, 4, 5].map((n) => ({
          layoutVersionId: lvEligible!.id,
          sectionId: secElg!.id,
          rowId: rowElg!.id,
          seatNumber: n,
          seatLabel: `B${n}`,
          categoryId: catReg!.id,
          xPosition: String(15 + n * 10),
          yPosition: '40',
          zPosition: '1.0',
          isSellable: true,
          status: 'ACTIVE' as const,
        })),
      )
      .returning();
    seatEligibleIds = eSeats.map((s) => s.id);

    const [movie] = await db
      .insert(movies)
      .values({
        title: 'Nebula Premiere',
        slug: 'nebula-premiere-p12',
        description: 'Phase 12 E2E movie.',
        durationMinutes: 120,
        releaseDate: '2026-11-15',
        ageRating: 'PG-13',
        language: 'English',
        status: 'NOW_SHOWING',
      })
      .returning();

    const futStart = new Date(Date.now() + 24 * 60 * 60_000);
    const elgStart = new Date(Date.now() + 10 * 60_000); // Starts in 10 minutes -> inside 45-min entry window!

    const [stFut, stElg] = await db
      .insert(showtimes)
      .values([
        {
          movieId: movie!.id,
          branchId: branch1Id,
          screenId: screenFuture!.id,
          layoutVersionId: lvFuture!.id,
          startTime: futStart,
          endTime: new Date(futStart.getTime() + 120 * 60_000),
          turnaroundEndsAt: new Date(futStart.getTime() + 140 * 60_000),
          turnaroundMinutes: 20,
          language: 'English',
          basePrice: '500.00',
          pricingCurrency: 'BDT',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
        {
          movieId: movie!.id,
          branchId: branch1Id,
          screenId: screenEligible!.id,
          layoutVersionId: lvEligible!.id,
          startTime: elgStart,
          endTime: new Date(elgStart.getTime() + 120 * 60_000),
          turnaroundEndsAt: new Date(elgStart.getTime() + 140 * 60_000),
          turnaroundMinutes: 20,
          language: 'English',
          basePrice: '450.00',
          pricingCurrency: 'BDT',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      ])
      .returning();

    showtimeFutureId = stFut!.id;
    showtimeEligibleId = stElg!.id;
    await initService.initializeForShowtime(showtimeFutureId);
    await initService.initializeForShowtime(showtimeEligibleId);

    const [term] = await db
      .insert(posTerminals)
      .values({
        branchId: branch1Id,
        terminalCode: 'POS-GATE-01',
        name: 'Counter & Entry Gate 1',
        isActive: true,
        printerConfig: { paperWidth: '80mm' },
      })
      .returning();
    terminal1Id = term!.id;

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

    await createUser('super12@scenovix.test', 'Super Admin', RoleCode.SuperAdmin, 'SUPER_ADMIN');
    await createUser(
      'mgr12a@scenovix.test',
      'Dhaka Manager',
      RoleCode.BranchManager,
      'EMPLOYEE',
      branch1Id,
    );
    await createUser(
      'cashier12@scenovix.test',
      'Dhaka Cashier',
      RoleCode.Cashier,
      'EMPLOYEE',
      branch1Id,
    );
    await createUser(
      'gate12@scenovix.test',
      'Gate Operator',
      RoleCode.TicketOperator,
      'EMPLOYEE',
      branch1Id,
    );
    await createUser(
      'mgr12b@scenovix.test',
      'CGP Manager',
      RoleCode.BranchManager,
      'EMPLOYEE',
      branch2Id,
    );
    await createUser('cust12a@scenovix.test', 'Customer A', RoleCode.Customer, 'CUSTOMER');
    await createUser('cust12b@scenovix.test', 'Customer B', RoleCode.Customer, 'CUSTOMER');

    const login = async (endpoint: string, identifier: string) => {
      const res = await request(app.getHttpServer())
        .post(endpoint)
        .send({ identifier, password: 'StrongPass!123' });
      return res.body.data.accessToken as string;
    };

    adminToken = await login('/api/v1/auth/admin/login', 'super12@scenovix.test');
    mgr1Token = await login('/api/v1/auth/employee/login', 'mgr12a@scenovix.test');
    cashier1Token = await login('/api/v1/auth/employee/login', 'cashier12@scenovix.test');
    operator1Token = await login('/api/v1/auth/employee/login', 'gate12@scenovix.test');
    mgr2Token = await login('/api/v1/auth/employee/login', 'mgr12b@scenovix.test');
    cust1Token = await login('/api/v1/auth/customer/login', 'cust12a@scenovix.test');
    cust2Token = await login('/api/v1/auth/customer/login', 'cust12b@scenovix.test');
  });

  afterAll(async () => {
    await app?.close();
    await pgTest?.close();
  });

  async function holdCustomerSeats(token: string, showtimeId: string, seatsToHold: string[]) {
    const res = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${showtimeId}/holds`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: seatsToHold });
    expect(res.status).toBe(201);
    return res.body.data.holdGroupId as string;
  }

  async function confirmOnlineBooking(token: string, showtimeId: string, seatsToBook: string[]) {
    const holdGroupId = await holdCustomerSeats(token, showtimeId, seatsToBook);
    const bRes = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ holdGroupId, showtimeId });
    expect(bRes.status).toBe(201);
    const bookingId = bRes.body.data.id as string;

    // Pending booking must have 0 tickets
    const preRows = await db.select().from(tickets).where(eq(tickets.bookingId, bookingId));
    expect(preRows).toHaveLength(0);

    const pRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingId}/payment`)
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ paymentMethod: 'CARD' });
    expect(pRes.status).toBe(201);

    sandboxProvider.setTestSessionOutcome(pRes.body.data.providerReference, { status: 'PAID' });

    const vRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingId}/payment/verify`)
      .set('Authorization', `Bearer ${token}`)
      .send({ paymentId: pRes.body.data.paymentId });
    expect(vRes.status).toBe(200);
    expect(vRes.body.data.bookingStatus).toBe('CONFIRMED');

    // Duplicate verify remains strictly idempotent
    const vDup = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingId}/payment/verify`)
      .set('Authorization', `Bearer ${token}`)
      .send({ paymentId: pRes.body.data.paymentId });
    expect(vDup.status).toBe(200);

    return bookingId;
  }

  it('1. issues 1 unique encrypted QR ticket per seat idempotently on ONLINE payment confirmation without leaking raw tokens in notifications', async () => {
    const bookingId = await confirmOnlineBooking(cust1Token, showtimeEligibleId, [
      seatEligibleIds[0]!,
      seatEligibleIds[1]!,
      seatEligibleIds[2]!,
    ]);

    const tListRes = await request(app.getHttpServer())
      .get(`/api/v1/customer/tickets/booking/${bookingId}`)
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(tListRes.status).toBe(200);
    expect(tListRes.body.data.tickets).toHaveLength(3);

    const dbRows = await db.select().from(tickets).where(eq(tickets.bookingId, bookingId));
    expect(dbRows).toHaveLength(3);
    const hashes = new Set(dbRows.map((r) => r.qrCodeTokenHash));
    const numbers = new Set(dbRows.map((r) => r.ticketNumber));
    expect(hashes.size).toBe(3);
    expect(numbers.size).toBe(3);
    expect(dbRows.every((r) => Boolean(r.qrCodeCredentialCiphertext))).toBe(true);

    // Other customer cannot read or download PDF
    const stolenRes = await request(app.getHttpServer())
      .get(`/api/v1/customer/tickets/${dbRows[0]!.id}`)
      .set('Authorization', `Bearer ${cust2Token}`);
    expect(stolenRes.status).toBe(403);

    const pdfRes = await request(app.getHttpServer())
      .get(`/api/v1/customer/tickets/${dbRows[0]!.id}/pdf`)
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');
    expect(pdfRes.body.slice(0, 5).toString('utf8')).toBe('%PDF-');

    const notifRows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.type, 'TICKET_ISSUED'));
    expect(notifRows.length).toBeGreaterThanOrEqual(1);
    const rawQrUrl = tListRes.body.data.tickets[0].qrPayload as string;
    const rawToken = rawQrUrl.split('/').pop()!;
    expect(JSON.stringify(notifRows)).not.toContain(rawToken);
  });

  it('2. issues digital tickets immediately on POS CASH counter sales', async () => {
    const openShiftRes = await request(app.getHttpServer())
      .post('/api/v1/pos/shifts/open')
      .set('Authorization', `Bearer ${cashier1Token}`)
      .send({ terminalId: terminal1Id, openingCashBalance: '500.00' });
    expect(openShiftRes.status).toBe(201);

    const holdPosRes = await request(app.getHttpServer())
      .post(`/api/v1/pos/showtimes/${showtimeEligibleId}/holds`)
      .set('Authorization', `Bearer ${cashier1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatEligibleIds[3]!, seatEligibleIds[4]!] });
    expect(holdPosRes.status).toBe(201);

    const saleRes = await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${cashier1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        holdGroupId: holdPosRes.body.data.holdGroupId,
        showtimeId: showtimeEligibleId,
        terminalId: terminal1Id,
        paymentMethod: 'CASH',
        amountTendered: '1000.00',
        customerName: 'Walk-in Guest',
      });
    expect(saleRes.status).toBe(201);

    const posBookingId = saleRes.body.data.sale.id as string;
    const posTickets = await db.select().from(tickets).where(eq(tickets.bookingId, posBookingId));
    expect(posTickets).toHaveLength(2);
    expect(posTickets.every((t) => t.status === 'ISSUED')).toBe(true);
  });

  it('3. enforces atomic single-use QR check-in under concurrency and rejects duplicate, wrong-branch, invalid, and post-checkin customer refunds', async () => {
    const custTicketsRes = await request(app.getHttpServer())
      .get('/api/v1/customer/tickets')
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(custTicketsRes.status).toBe(200);
    const bookingTicket = custTicketsRes.body.data[0]!;

    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/customer/tickets/${bookingTicket.id}`)
      .set('Authorization', `Bearer ${cust1Token}`);
    const qrPayload = detailRes.body.data.qrPayload as string;
    const tokenOnly = qrPayload.split('/').pop()!;

    // Public non-PII verification works prior to check-in
    const publicRes = await request(app.getHttpServer()).get(
      `/api/v1/public/tickets/verify/${tokenOnly}`,
    );
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.data.valid).toBe(true);
    expect(JSON.stringify(publicRes.body.data)).not.toContain('cust12a@scenovix.test');

    // Wrong branch scan rejected and logged on branch2 without affecting branch1 ticket
    const wrongBranchRes = await request(app.getHttpServer())
      .post('/api/v1/pos/tickets/verify')
      .set('Authorization', `Bearer ${mgr2Token}`)
      .send({ qrTokenOrUrl: qrPayload, branchId: branch2Id });
    expect(wrongBranchRes.status).toBe(200);
    expect(wrongBranchRes.body.data.valid).toBe(false);
    expect(wrongBranchRes.body.data.resultCode).toBe('WRONG_BRANCH');

    // Concurrent check-in race -> strictly ONE wins and ONE gets ALREADY_CHECKED_IN
    const [scanA, scanB] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/pos/tickets/verify')
        .set('Authorization', `Bearer ${operator1Token}`)
        .send({ qrTokenOrUrl: qrPayload, branchId: branch1Id }),
      request(app.getHttpServer())
        .post('/api/v1/pos/tickets/verify')
        .set('Authorization', `Bearer ${mgr1Token}`)
        .send({ qrTokenOrUrl: qrPayload, branchId: branch1Id }),
    ]);
    expect(scanA.status).toBe(200);
    expect(scanB.status).toBe(200);

    const outcomes = [scanA.body.data.resultCode, scanB.body.data.resultCode].sort();
    expect(outcomes).toEqual(['ALREADY_CHECKED_IN', 'VALID']);

    const checkins = await db
      .select()
      .from(ticketCheckins)
      .where(eq(ticketCheckins.ticketId, bookingTicket.id));
    expect(checkins).toHaveLength(1);

    // Customer refund is now blocked once booking has checked-in ticket
    const postCheckinRefund = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingTicket.bookingId}/refunds`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ reason: 'Trying to refund after entering hall' });
    expect(postCheckinRefund.status).toBe(409);

    // Invalid QR format logged safely
    const invalidRes = await request(app.getHttpServer())
      .post('/api/v1/pos/tickets/verify')
      .set('Authorization', `Bearer ${operator1Token}`)
      .send({ qrTokenOrUrl: 'tampered_not_a_real_ticket_token_123456', branchId: branch1Id });
    expect(invalidRes.status).toBe(200);
    expect(invalidRes.body.data.resultCode).toBe('INVALID');
  });

  it('4. enforces entry window timing, manual lookup/check-in, voiding, full refund revocation, and audit scan logs', async () => {
    // Future showtime (24h away) -> NOT_YET_VALID
    const futureBookingId = await confirmOnlineBooking(cust2Token, showtimeFutureId, [
      seatFutureIds[0]!,
      seatFutureIds[1]!,
    ]);
    const futDetailRes = await request(app.getHttpServer())
      .get(`/api/v1/customer/tickets/booking/${futureBookingId}`)
      .set('Authorization', `Bearer ${cust2Token}`);
    const futTicket1 = futDetailRes.body.data.tickets[0]!;
    const futTicket2 = futDetailRes.body.data.tickets[1]!;

    const earlyScanRes = await request(app.getHttpServer())
      .post('/api/v1/pos/tickets/verify')
      .set('Authorization', `Bearer ${operator1Token}`)
      .send({ qrTokenOrUrl: futTicket1.qrPayload, branchId: branch1Id });
    expect(earlyScanRes.status).toBe(200);
    expect(earlyScanRes.body.data.resultCode).toBe('NOT_YET_VALID');

    // Update branch entry policy and verify audit/persistence
    const policyPutRes = await request(app.getHttpServer())
      .put(`/api/v1/pos/tickets/entry-policy/${branch1Id}`)
      .set('Authorization', `Bearer ${mgr1Token}`)
      .send({
        entryOpenMinutesBefore: 60,
        entryCloseMinutesAfterStart: 45,
        entryInstructions: 'Doors open 60m prior',
      });
    expect(policyPutRes.status).toBe(200);
    expect(policyPutRes.body.data.entryOpenMinutesBefore).toBe(60);

    // Lookup POS tickets by ticketNumber & test manual check-in on eligible ticket from booking 1
    const cust1TicketsRes = await request(app.getHttpServer())
      .get('/api/v1/customer/tickets')
      .set('Authorization', `Bearer ${cust1Token}`);
    const issuedTicket = cust1TicketsRes.body.data.find(
      (t: { status: string }) => t.status === 'ISSUED',
    )!;

    const lookupRes = await request(app.getHttpServer())
      .get(`/api/v1/pos/tickets/lookup?query=${issuedTicket.ticketNumber}&branchId=${branch1Id}`)
      .set('Authorization', `Bearer ${operator1Token}`);
    expect(lookupRes.status).toBe(200);
    expect(lookupRes.body.data.length).toBeGreaterThanOrEqual(1);

    const manualOk = await request(app.getHttpServer())
      .post('/api/v1/pos/tickets/verify-manual')
      .set('Authorization', `Bearer ${operator1Token}`)
      .send({ ticketNumber: issuedTicket.ticketNumber, branchId: branch1Id });
    expect(manualOk.status).toBe(200);
    expect(manualOk.body.data.valid).toBe(true);
    expect(manualOk.body.data.resultCode).toBe('VALID');

    const manualDup = await request(app.getHttpServer())
      .post('/api/v1/pos/tickets/verify-manual')
      .set('Authorization', `Bearer ${operator1Token}`)
      .send({ ticketId: issuedTicket.id, branchId: branch1Id });
    expect(manualDup.status).toBe(200);
    expect(manualDup.body.data.resultCode).toBe('ALREADY_CHECKED_IN');

    // Void ticket #2 -> QR scan returns VOIDED & customer detail removes QR payload
    const voidRes = await request(app.getHttpServer())
      .post(`/api/v1/pos/tickets/${futTicket2.id}/void`)
      .set('Authorization', `Bearer ${mgr1Token}`)
      .send({ reason: 'Security reissue test' });
    expect(voidRes.status).toBe(200);
    expect(voidRes.body.data.status).toBe('VOIDED');

    const voidScan = await request(app.getHttpServer())
      .post('/api/v1/pos/tickets/verify')
      .set('Authorization', `Bearer ${operator1Token}`)
      .send({ qrTokenOrUrl: futTicket2.qrPayload, branchId: branch1Id });
    expect(voidScan.status).toBe(200);
    expect(voidScan.body.data.resultCode).toBe('VOIDED');

    // Full refund on futureBookingId -> remaining ISSUED ticket becomes REFUNDED & ciphertext cleared
    const refundRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${futureBookingId}/refunds`)
      .set('Authorization', `Bearer ${cust2Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ reason: 'Plans changed' });
    expect(refundRes.status).toBe(201);
    expect(refundRes.body.data.status).toBe('SUCCEEDED');

    const [revokedRow] = await db.select().from(tickets).where(eq(tickets.id, futTicket1.id));
    expect(revokedRow!.status).toBe('REFUNDED');
    expect(revokedRow!.qrCodeCredentialCiphertext).toBeNull();

    const refundedScan = await request(app.getHttpServer())
      .post('/api/v1/pos/tickets/verify')
      .set('Authorization', `Bearer ${operator1Token}`)
      .send({ qrTokenOrUrl: futTicket1.qrPayload, branchId: branch1Id });
    expect(refundedScan.status).toBe(200);
    expect(refundedScan.body.data.resultCode).toBe('REFUNDED');

    // Scan history endpoint returns paginated { items, meta }
    const logsRes = await request(app.getHttpServer())
      .get(`/api/v1/pos/tickets/scan-logs?branchId=${branch1Id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(logsRes.status).toBe(200);
    expect(Array.isArray(logsRes.body.data.items)).toBe(true);
    expect(logsRes.body.data.meta.totalItems).toBeGreaterThanOrEqual(5);

    const dbLogs = await db
      .select()
      .from(ticketScanLogs)
      .where(and(eq(ticketScanLogs.branchId, branch1Id)));
    expect(dbLogs.length).toBeGreaterThanOrEqual(5);
  });
});
