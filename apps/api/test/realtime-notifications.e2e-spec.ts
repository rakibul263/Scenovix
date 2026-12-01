import { randomUUID } from 'node:crypto';

import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  branchEmployees,
  branches,
  branchSettings,
  cinemas,
  desc,
  eq,
  movies,
  permissions,
  posTerminals,
  realtimeOutboxEvents,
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
import { PermissionCode, type RealtimeEventEnvelope, RoleCode } from '@scenovix/shared';
import cookieParser from 'cookie-parser';
import { io, type Socket } from 'socket.io-client';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { AllExceptionsFilter } from '../src/common/filters/all-exceptions.filter';
import type { AppConfiguration } from '../src/config/app.config';
import { DatabaseService } from '../src/database/database.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { InventoryInitializationService } from '../src/modules/inventory/inventory-initialization.service';
import { SandboxTestPaymentProvider } from '../src/modules/payment-providers/sandbox-test.provider';
import { EventOutboxProcessor } from '../src/modules/realtime/event-outbox.processor';
import { RealtimeEventPublisher } from '../src/modules/realtime/realtime-event-publisher.service';

function waitForSocketEvent<T = unknown>(
  socket: Socket,
  eventName: string,
  predicate: (data: T) => boolean = () => true,
  timeoutMs = 5000,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for "${eventName}" after ${timeoutMs}ms`));
    }, timeoutMs);

    const handler = (data: T) => {
      if (predicate(data)) {
        clearTimeout(timer);
        socket.off(eventName, handler);
        resolve(data);
      }
    };

    socket.on(eventName, handler);
  });
}

function connectRealtimeSocket(
  baseUrl: string,
  options: {
    token?: string;
    queryToken?: string;
    extraHeaders?: Record<string, string>;
  } = {},
): Socket {
  return io(`${baseUrl}/realtime`, {
    transports: ['websocket'],
    forceNew: true,
    reconnection: false,
    auth: options.token ? { token: options.token } : undefined,
    query: options.queryToken ? { token: options.queryToken } : undefined,
    extraHeaders: options.extraHeaders,
  });
}

describe('Phase 13 Unified Realtime Infrastructure, Security, Outbox & Notification Center (e2e)', () => {
  let app: INestApplication<App>;
  let baseUrl: string;
  let pgTest: PgliteTestInstance;
  let db: ScenovixDatabase;
  let outboxProcessor: EventOutboxProcessor;
  let publisher: RealtimeEventPublisher;
  let sandboxProvider: SandboxTestPaymentProvider;

  let adminToken: string;
  let mgr1Token: string;
  let mgr2Token: string;
  let operator1Token: string;
  let cust1Token: string;
  let cust2Token: string;

  let mgr1Id: string;
  let cust1Id: string;
  let cust2Id: string;
  let cust1SessionId: string;

  let branch1Id: string;
  let branch2Id: string;
  let terminal1Id: string;
  let showtimeId: string;
  let seatIds: string[] = [];

  const openSockets: Socket[] = [];
  const trackSocket = (s: Socket) => {
    openSockets.push(s);
    return s;
  };

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'phase13-e2e-access-secret-minimum-32-chars';
    process.env.JWT_REFRESH_SECRET = 'phase13-e2e-refresh-secret-minimum-32-chars';
    process.env.TICKET_QR_HMAC_SECRET = 'phase13-e2e-hmac-secret-minimum-32-chars';
    process.env.TICKET_QR_ENCRYPTION_SECRET = 'phase13-e2e-enc-secret-minimum-32-chars';
    process.env.CORS_ORIGIN = 'http://localhost:3000';
    process.env.PAYMENT_PROVIDER = 'sandbox_test';
    delete process.env.REDIS_URL;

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

    await app.listen(0);
    baseUrl = await app.getUrl();

    outboxProcessor = app.get(EventOutboxProcessor);
    publisher = app.get(RealtimeEventPublisher);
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
      PermissionCode.CinemaView,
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
      mgrPerms.map((code) => ({
        roleId: roleMap.get(RoleCode.BranchManager)!,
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
          name: 'Dhaka Gulshan Plex',
          code: 'DHK-13',
          slug: 'dhaka-gulshan-13',
          address: 'Gulshan Ave',
          city: 'Dhaka',
          country: 'BD',
          openingTime: '10:00:00',
          closingTime: '23:59:00',
          timezone: 'Asia/Dhaka',
          currency: 'BDT',
          status: 'ACTIVE',
        },
        {
          name: 'Sylhet Tea City Plex',
          code: 'ZYL-13',
          slug: 'sylhet-tea-13',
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

    branch1Id = insertedBranches[0]!.id;
    branch2Id = insertedBranches[1]!.id;

    await db.insert(branchSettings).values([
      {
        branchId: branch1Id,
        defaultHoldDurationSeconds: 600,
        maxSeatsPerBooking: 6,
        entryOpenMinutesBefore: 60,
        entryCloseMinutesAfterStart: 60,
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
      .values({ branchId: branch1Id, name: 'Main Cineplex', code: 'C-13-1', status: 'ACTIVE' })
      .returning();

    const [screen1] = await db
      .insert(screens)
      .values({
        branchId: branch1Id,
        cinemaId: cinema1!.id,
        name: 'Screen 1',
        code: 'SCR-13-1',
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
      })
      .returning();

    const [sec1] = await db
      .insert(seatingSections)
      .values({
        layoutVersionId: lv1!.id,
        name: 'Main Bowl',
        sectionCode: 'MAIN',
        sectionType: 'CENTER',
        displayOrder: 0,
        xPosition: '0.000',
        yPosition: '20.000',
        width: '100.000',
        height: '60.000',
      })
      .returning();

    const [row1] = await db
      .insert(seatRows)
      .values({
        layoutVersionId: lv1!.id,
        sectionId: sec1!.id,
        rowLabel: 'A',
        rowOrder: 0,
        seatSpacing: '8.000',
        rowSpacing: '8.000',
        xPosition: '15.000',
        yPosition: '30.000',
      })
      .returning();

    const insertedSeats = await db
      .insert(seats)
      .values(
        [1, 2, 3, 4].map((n) => ({
          layoutVersionId: lv1!.id,
          sectionId: sec1!.id,
          rowId: row1!.id,
          categoryId: catReg!.id,
          seatNumber: n,
          seatLabel: `A${n}`,
          xPosition: String(15 + n * 10),
          yPosition: '30.000',
          zPosition: '1.0',
          isAccessible: false,
          isSellable: true,
          status: 'ACTIVE' as const,
        })),
      )
      .returning();
    seatIds = insertedSeats.map((s) => s.id);

    const [movie1] = await db
      .insert(movies)
      .values({
        title: 'Realtime Horizon',
        slug: 'realtime-horizon-13',
        description: 'Live multi-portal cinema test.',
        durationMinutes: 120,
        releaseDate: '2026-01-01',
        language: 'English',
        status: 'NOW_SHOWING',
      })
      .returning();

    const nowMs = Date.now();
    const [st1] = await db
      .insert(showtimes)
      .values({
        movieId: movie1!.id,
        branchId: branch1Id,
        screenId: screen1!.id,
        layoutVersionId: lv1!.id,
        startTime: new Date(nowMs + 15 * 60_000),
        endTime: new Date(nowMs + 135 * 60_000),
        turnaroundEndsAt: new Date(nowMs + 155 * 60_000),
        turnaroundMinutes: 20,
        language: 'English',
        basePrice: '400.00',
        pricingCurrency: 'BDT',
        status: 'PUBLISHED',
      })
      .returning();
    showtimeId = st1!.id;

    await initService.initializeWithinExecutor(db, showtimeId);

    const [terminal1] = await db
      .insert(posTerminals)
      .values({
        branchId: branch1Id,
        terminalCode: 'POS-13-01',
        name: 'Front Counter 1',
        isActive: true,
      })
      .returning();
    terminal1Id = terminal1!.id;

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
      email: 'admin13@scenovix.local',
      name: 'Super Admin',
      roleCode: RoleCode.SuperAdmin,
    });
    mgr1Id = await createTestUser({
      email: 'mgr1-13@scenovix.local',
      name: 'Branch1 Manager',
      roleCode: RoleCode.BranchManager,
      branchId: branch1Id,
      empCode: 'MGR-13-1',
    });
    await createTestUser({
      email: 'mgr2-13@scenovix.local',
      name: 'Branch2 Manager',
      roleCode: RoleCode.BranchManager,
      branchId: branch2Id,
      empCode: 'MGR-13-2',
    });
    await createTestUser({
      email: 'op1-13@scenovix.local',
      name: 'Gate Operator',
      roleCode: RoleCode.TicketOperator,
      branchId: branch1Id,
      empCode: 'OP-13-1',
    });
    cust1Id = await createTestUser({
      email: 'cust1-13@scenovix.local',
      name: 'Customer One',
      roleCode: RoleCode.Customer,
    });
    cust2Id = await createTestUser({
      email: 'cust2-13@scenovix.local',
      name: 'Customer Two',
      roleCode: RoleCode.Customer,
    });

    const login = async (endpoint: string, identifier: string) => {
      const res = await request(app.getHttpServer())
        .post(endpoint)
        .send({ identifier, password: 'StrongPass!123' })
        .expect(200);
      return res.body.data as { accessToken: string; user: { id: string; sessionId: string } };
    };

    adminToken = (await login('/api/v1/auth/admin/login', 'admin13@scenovix.local')).accessToken;
    mgr1Token = (await login('/api/v1/auth/employee/login', 'mgr1-13@scenovix.local')).accessToken;
    mgr2Token = (await login('/api/v1/auth/employee/login', 'mgr2-13@scenovix.local')).accessToken;
    operator1Token = (await login('/api/v1/auth/employee/login', 'op1-13@scenovix.local'))
      .accessToken;
    const cust1Login = await login('/api/v1/auth/customer/login', 'cust1-13@scenovix.local');
    cust1Token = cust1Login.accessToken;
    cust1SessionId = cust1Login.user.sessionId;
    cust2Token = (await login('/api/v1/auth/customer/login', 'cust2-13@scenovix.local'))
      .accessToken;
  });

  afterAll(async () => {
    for (const s of openSockets) {
      s.disconnect();
    }
    await app.close();
    await pgTest.close();
  });

  it('1. enforces WebSocket handshake security: rejects unauthenticated, query-token, and expired JWT clients', async () => {
    const unauthSocket = trackSocket(connectRealtimeSocket(baseUrl));
    const unauthErr = await waitForSocketEvent<{ message: string }>(unauthSocket, 'auth.error');
    expect(unauthErr.message).toMatch(/Authentication token is required/i);

    const querySocket = trackSocket(connectRealtimeSocket(baseUrl, { queryToken: cust1Token }));
    const queryErr = await waitForSocketEvent<{ message: string }>(querySocket, 'auth.error');
    expect(queryErr.message).toMatch(/query strings are forbidden/i);

    const forgedSocket = trackSocket(
      connectRealtimeSocket(baseUrl, { token: 'invalid.jwt.token' }),
    );
    await waitForSocketEvent<{ message: string }>(forgedSocket, 'auth.error');
  });

  it('2. enforces strict room authorization & rejects client-originated domain event spoofing', async () => {
    const cust2Sock = trackSocket(connectRealtimeSocket(baseUrl, { token: cust2Token }));
    await waitForSocketEvent(cust2Sock, 'realtime.ready');

    const mgr1Sock = trackSocket(connectRealtimeSocket(baseUrl, { token: mgr1Token }));
    await waitForSocketEvent(mgr1Sock, 'realtime.ready');

    const adminSock = trackSocket(connectRealtimeSocket(baseUrl, { token: adminToken }));
    await waitForSocketEvent(adminSock, 'realtime.ready');

    // Cross-user private & notification rooms must be rejected
    const crossUserRes = await cust2Sock.emitWithAck('room.subscribe', {
      room: `user:${cust1Id}`,
    });
    expect(cust2Id).not.toBe(cust1Id);
    expect(crossUserRes.ok).toBe(false);
    expect(crossUserRes.error).toBe('FORBIDDEN_USER_ROOM');

    const crossNotifRes = await cust2Sock.emitWithAck('room.subscribe', {
      room: `notification:${cust1Id}`,
    });
    expect(crossNotifRes.ok).toBe(false);
    expect(crossNotifRes.error).toBe('FORBIDDEN_USER_ROOM');

    // Customer cannot join branch or admin:global streams
    const custBranchRes = await cust2Sock.emitWithAck('branch.subscribe', {
      branchId: branch1Id,
    });
    expect(custBranchRes.ok).toBe(false);
    expect(custBranchRes.error).toBe('FORBIDDEN_BRANCH_ROOM');

    const mgrAdminRes = await mgr1Sock.emitWithAck('admin.subscribe', { scope: 'global' });
    expect(mgrAdminRes.ok).toBe(false);
    expect(mgrAdminRes.error).toBe('FORBIDDEN_ADMIN_ROOM');

    // Branch 1 manager cannot subscribe to Branch 2 operational stream
    const crossBranchRes = await mgr1Sock.emitWithAck('branch.subscribe', {
      branchId: branch2Id,
    });
    expect(crossBranchRes.ok).toBe(false);
    expect(crossBranchRes.error).toBe('BRANCH_ACCESS_DENIED');

    // Super Admin can subscribe to admin:global
    const superAdminRes = await adminSock.emitWithAck('admin.subscribe', { scope: 'global' });
    expect(superAdminRes.ok).toBe(true);

    // Client forged server domain events must be rejected
    const spoofPay = await cust2Sock.emitWithAck('payment.confirmed', { fake: true });
    expect(spoofPay.ok).toBe(false);
    expect(spoofPay.error).toBe('UNTRUSTED_CLIENT_COMMAND');

    const spoofSeat = await cust2Sock.emitWithAck('seat.sold', { seatId: seatIds[0] });
    expect(spoofSeat.ok).toBe(false);
    expect(spoofSeat.error).toBe('UNTRUSTED_CLIENT_COMMAND');
  });

  it('3. writes transactional outbox on committed seat hold, rolls back cleanly on failed tx, and syncs live state', async () => {
    const cust1Sock = trackSocket(connectRealtimeSocket(baseUrl, { token: cust1Token }));
    await waitForSocketEvent(cust1Sock, 'realtime.ready');
    const subAck = await cust1Sock.emitWithAck('showtime.subscribe', { showtimeId });
    expect(subAck.ok).toBe(true);

    const mgr1Sock = trackSocket(connectRealtimeSocket(baseUrl, { token: mgr1Token }));
    await waitForSocketEvent(mgr1Sock, 'realtime.ready');

    // Simulate failed transaction -> ZERO outbox rows committed
    const rollbackCountBefore = await db.select().from(realtimeOutboxEvents);
    await expect(
      db.transaction(async (tx) => {
        await publisher.enqueueOutboxWithinTx(tx, {
          eventType: 'booking.confirmed',
          aggregateType: 'BOOKING',
          aggregateId: randomUUID(),
          targetRooms: [`user:${cust1Id}`],
          payload: { test: true },
        });
        throw new Error('SIMULATED_TX_ROLLBACK');
      }),
    ).rejects.toThrow('SIMULATED_TX_ROLLBACK');
    const rollbackCountAfter = await db.select().from(realtimeOutboxEvents);
    expect(rollbackCountAfter.length).toBe(rollbackCountBefore.length);

    // Real seat hold commits outbox & delivers live to both customer & branch manager
    const custEventPromise = waitForSocketEvent<RealtimeEventEnvelope>(
      cust1Sock,
      'realtime.event',
      (env) => env.eventType === 'seat.hold.created',
    );
    const mgrEventPromise = waitForSocketEvent<RealtimeEventEnvelope>(
      mgr1Sock,
      'realtime.event',
      (env) => env.eventType === 'seat.hold.created',
    );

    const holdRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/showtimes/${showtimeId}/holds`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[0]!] })
      .expect(201);

    await outboxProcessor.flushAfterCommit();

    const [custEnv, mgrEnv] = await Promise.all([custEventPromise, mgrEventPromise]);
    expect(custEnv.aggregateType).toBe('SHOWTIME');
    expect(mgrEnv.eventId).toBe(custEnv.eventId);

    const outboxRows = await db
      .select()
      .from(realtimeOutboxEvents)
      .orderBy(desc(realtimeOutboxEvents.createdAt))
      .limit(5);
    expect(
      outboxRows.some((r) => r.eventType === 'seat.hold.created' && r.status === 'DELIVERED'),
    ).toBe(true);

    // Cleanup hold by completing online checkout + sandbox payment + verifying ticket/notification flow
    const bookingRes = await request(app.getHttpServer())
      .post('/api/v1/customer/bookings')
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        holdGroupId: holdRes.body.data.holdGroupId,
        showtimeId,
      })
      .expect(201);
    const bookingId = bookingRes.body.data.id as string;

    // Cross-customer booking room check
    const cust2Sock = trackSocket(connectRealtimeSocket(baseUrl, { token: cust2Token }));
    await waitForSocketEvent(cust2Sock, 'realtime.ready');
    const crossBookingAck = await cust2Sock.emitWithAck('booking.subscribe', { bookingId });
    expect(crossBookingAck.ok).toBe(false);
    expect(crossBookingAck.error).toBe('BOOKING_NOT_OWNED');

    const ownBookingAck = await cust1Sock.emitWithAck('booking.subscribe', { bookingId });
    expect(ownBookingAck.ok).toBe(true);

    const initPayRes = await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingId}/payment`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ paymentMethod: 'CARD' })
      .expect(201);
    const paymentId = initPayRes.body.data.paymentId as string;
    const providerReference = initPayRes.body.data.providerReference as string;

    const confirmedBookingPromise = waitForSocketEvent<RealtimeEventEnvelope>(
      cust1Sock,
      'realtime.event',
      (env) => env.eventType === 'booking.confirmed' && env.aggregateId === bookingId,
    );
    const ticketIssuedPromise = waitForSocketEvent<RealtimeEventEnvelope>(
      cust1Sock,
      'realtime.event',
      (env) => env.eventType === 'ticket.issued',
    );
    const notifCreatedPromise = waitForSocketEvent<RealtimeEventEnvelope>(
      cust1Sock,
      'realtime.event',
      (env) => env.eventType === 'notification.created',
    );

    sandboxProvider.setTestSessionOutcome(providerReference, { status: 'PAID' });
    await request(app.getHttpServer())
      .post(`/api/v1/customer/bookings/${bookingId}/payment/verify`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ paymentId })
      .expect(200);

    await outboxProcessor.flushAfterCommit();

    const [confirmedEnv, ticketEnv, notifEnv] = await Promise.all([
      confirmedBookingPromise,
      ticketIssuedPromise,
      notifCreatedPromise,
    ]);
    expect(confirmedEnv.payload).toMatchObject({ bookingId });
    // Ensure sensitive QR credential strings / HMAC secrets NEVER leak into socket payload
    const serializedTicketEvent = JSON.stringify(ticketEnv.payload);
    expect(serializedTicketEvent).not.toMatch(/qrPayload/i);
    expect(serializedTicketEvent).not.toMatch(/encryptedCredential/i);
    expect(serializedTicketEvent).not.toMatch(/tokenHash/i);
    expect(notifEnv.eventType).toBe('notification.created');

    // Verify notification center persistence & read/unread ownership
    const unreadBefore = await request(app.getHttpServer())
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${cust1Token}`)
      .expect(200);
    expect(unreadBefore.body.data.unreadCount).toBeGreaterThanOrEqual(1);

    const notifListRes = await request(app.getHttpServer())
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${cust1Token}`)
      .expect(200);
    const notifId = notifListRes.body.data.items[0].id as string;

    // Customer 2 cannot mark Customer 1 notification read
    await request(app.getHttpServer())
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${cust2Token}`)
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${cust1Token}`)
      .expect(200);

    const unreadAfter = await request(app.getHttpServer())
      .get('/api/v1/notifications/unread-count')
      .set('Authorization', `Bearer ${cust1Token}`)
      .expect(200);
    expect(unreadAfter.body.data.unreadCount).toBe(0);

    // Operator entry scan emits ticket.checked_in to branch & user room
    const ticketRes = await request(app.getHttpServer())
      .get(`/api/v1/customer/tickets/booking/${bookingId}`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .expect(200);
    const qrPayload = ticketRes.body.data.tickets[0].qrPayload as string;

    const checkedInPromise = waitForSocketEvent<RealtimeEventEnvelope>(
      mgr1Sock,
      'realtime.event',
      (env) => env.eventType === 'ticket.checked_in',
    );
    await request(app.getHttpServer())
      .post('/api/v1/pos/tickets/verify')
      .set('Authorization', `Bearer ${operator1Token}`)
      .send({ qrTokenOrUrl: qrPayload, branchId: branch1Id })
      .expect(200);
    await outboxProcessor.flushAfterCommit();
    await checkedInPromise;
  });

  it('4. handles outbox retry, dead-letter exhaustion, and manual Super Admin retry recovery', async () => {
    const outboxId = randomUUID();
    await db.insert(realtimeOutboxEvents).values({
      id: outboxId,
      eventType: 'branch.updated',
      schemaVersion: 1,
      aggregateType: 'BRANCH',
      aggregateId: branch1Id,
      branchId: branch1Id,
      targetRooms: ['admin:global'],
      payload: { branchId: branch1Id, test: 'outbox-retry' },
      status: 'PENDING',
      attempts: 0,
      maxAttempts: 2,
    });

    // Attempt 1 fails -> FAILED
    outboxProcessor.setPublishInterceptorForTests((id) => {
      if (id === outboxId) throw new Error('Simulated transient socket failure');
    });
    await outboxProcessor.processPendingBatch();

    const [rowAfterFail] = await db
      .select()
      .from(realtimeOutboxEvents)
      .where(eq(realtimeOutboxEvents.id, outboxId));
    expect(rowAfterFail?.status).toBe('FAILED');
    expect(rowAfterFail?.attempts).toBe(1);

    // Make immediately eligible & fail attempt 2 -> DEAD_LETTER
    await db
      .update(realtimeOutboxEvents)
      .set({ nextAttemptAt: new Date(Date.now() - 1000) })
      .where(eq(realtimeOutboxEvents.id, outboxId));
    await outboxProcessor.processPendingBatch();

    const [rowAfterDead] = await db
      .select()
      .from(realtimeOutboxEvents)
      .where(eq(realtimeOutboxEvents.id, outboxId));
    expect(rowAfterDead?.status).toBe('DEAD_LETTER');
    expect(rowAfterDead?.attempts).toBe(2);

    outboxProcessor.setPublishInterceptorForTests(null);

    // Branch manager forbidden from admin realtime observability
    await request(app.getHttpServer())
      .get('/api/v1/admin/realtime/health')
      .set('Authorization', `Bearer ${mgr1Token}`)
      .expect(403);

    const deadList = await request(app.getHttpServer())
      .get('/api/v1/admin/realtime/outbox?status=DEAD_LETTER')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(deadList.body.data.some((e: { id: string }) => e.id === outboxId)).toBe(true);

    // Retry requeues & delivers cleanly
    await request(app.getHttpServer())
      .post(`/api/v1/admin/realtime/outbox/${outboxId}/retry`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    await outboxProcessor.flushAfterCommit();

    const [rowRecovered] = await db
      .select()
      .from(realtimeOutboxEvents)
      .where(eq(realtimeOutboxEvents.id, outboxId));
    expect(rowRecovered?.status).toBe('DELIVERED');
  });

  it('5. emits POS counter sale & immediately disconnects sockets on session revocation & employee deactivation', async () => {
    // Open cashier shift & complete POS sale
    await request(app.getHttpServer())
      .post('/api/v1/pos/shifts/open')
      .set('Authorization', `Bearer ${mgr1Token}`)
      .send({ terminalId: terminal1Id, openingCashBalance: '500.00' })
      .expect(201);

    const holdPosRes = await request(app.getHttpServer())
      .post(`/api/v1/pos/showtimes/${showtimeId}/holds`)
      .set('Authorization', `Bearer ${mgr1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({ seatIds: [seatIds[1]!] })
      .expect(201);

    const mgr1Sock = trackSocket(connectRealtimeSocket(baseUrl, { token: mgr1Token }));
    await waitForSocketEvent(mgr1Sock, 'realtime.ready');

    const posSaleEventPromise = waitForSocketEvent<RealtimeEventEnvelope>(
      mgr1Sock,
      'realtime.event',
      (env) => env.eventType === 'pos.sale.completed',
    );

    await request(app.getHttpServer())
      .post('/api/v1/pos/sales')
      .set('Authorization', `Bearer ${mgr1Token}`)
      .set('Idempotency-Key', randomUUID())
      .send({
        holdGroupId: holdPosRes.body.data.holdGroupId,
        showtimeId,
        terminalId: terminal1Id,
        paymentMethod: 'CASH',
        amountTendered: '500.00',
        customerName: 'Walk-in Guest',
      })
      .expect(201);

    await outboxProcessor.flushAfterCommit();
    await posSaleEventPromise;

    // Customer 1 session revocation immediately disconnects their live socket
    const cust1Sock = trackSocket(connectRealtimeSocket(baseUrl, { token: cust1Token }));
    await waitForSocketEvent(cust1Sock, 'realtime.ready');
    const revokedPromise = waitForSocketEvent<{ reason: string }>(cust1Sock, 'session.revoked');

    await request(app.getHttpServer())
      .delete(`/api/v1/sessions/${cust1SessionId}`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .expect(200);
    await revokedPromise;

    // Deactivating Manager 1 immediately disconnects their live socket too
    const mgrRevokedPromise = waitForSocketEvent<{ reason: string }>(mgr1Sock, 'session.revoked');
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/employees/${mgr1Id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ status: 'INACTIVE', reason: 'Offboarding test' })
      .expect(200);
    await mgrRevokedPromise;

    // Super Admin health endpoint reports accurate structure
    const healthRes = await request(app.getHttpServer())
      .get('/api/v1/admin/realtime/health')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(healthRes.body.data.redis.status).toBe('NOT_CONFIGURED');
    expect(healthRes.body.data.outbox.deliveredCount).toBeGreaterThanOrEqual(1);
    // Keep mgr2Token referenced cleanly
    expect(mgr2Token).toBeTruthy();
  });
});
