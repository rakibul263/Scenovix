import { createHash } from 'node:crypto';

import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  auditLogs,
  bookings,
  branchEmployees,
  branches,
  cinemas,
  desc,
  employeeInvitationTokens,
  eq,
  genres,
  movies,
  permissions,
  rolePermissions,
  roles,
  type ScenovixDatabase,
  screenLayoutVersions,
  screens,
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

describe('Phase 4 Super Admin Control Center & Dynamic Branch Management (e2e)', () => {
  let app: INestApplication<App>;
  let pgTest: PgliteTestInstance;
  let db: ScenovixDatabase;
  let passwordService: PasswordService;

  let superAdminAccessToken: string;
  let branchManagerAccessToken: string;
  let customerAccessToken: string;

  let branch1Id: string;
  let branch2Id: string;
  let branch3Id: string;
  let cashierRoleId: string;
  let supervisorRoleId: string;
  let superAdminRoleId: string;
  let superAdminId: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'phase4-e2e-access-secret-minimum-32-chars';
    process.env.JWT_REFRESH_SECRET = 'phase4-e2e-refresh-secret-minimum-32-chars';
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
      }),
    );
    app.useGlobalFilters(new AllExceptionsFilter());
    await app.init();

    passwordService = app.get(PasswordService);
    const adminHash = await passwordService.hash('AdminStrong!123');
    const staffHash = await passwordService.hash('StaffStrong!123');
    const custHash = await passwordService.hash('CustStrong!123');

    // Seed Permissions
    const permCodes = Object.values(PermissionCode);
    const insertedPerms = await db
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
      .returning();

    const permMap = new Map(insertedPerms.map((p) => [p.code, p.id]));

    // Seed Roles
    const insertedRoles = await db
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
        {
          code: RoleCode.TicketOperator,
          name: 'Ticket Operator',
          isSystem: true,
          isBranchScoped: true,
        },
        { code: RoleCode.Customer, name: 'Customer', isSystem: true, isBranchScoped: false },
      ])
      .returning();

    const roleMap = new Map(insertedRoles.map((r) => [r.code, r.id]));
    superAdminRoleId = roleMap.get(RoleCode.SuperAdmin)!;
    supervisorRoleId = roleMap.get(RoleCode.BranchSupervisor)!;
    cashierRoleId = roleMap.get(RoleCode.Cashier)!;

    await db.insert(rolePermissions).values([
      ...insertedPerms.map((p) => ({ roleId: superAdminRoleId, permissionId: p.id })),
      {
        roleId: roleMap.get(RoleCode.BranchManager)!,
        permissionId: permMap.get(PermissionCode.BranchView)!,
      },
      {
        roleId: supervisorRoleId,
        permissionId: permMap.get(PermissionCode.TicketView)!,
      },
      {
        roleId: cashierRoleId,
        permissionId: permMap.get(PermissionCode.TicketSell)!,
      },
      {
        roleId: roleMap.get(RoleCode.Customer)!,
        permissionId: permMap.get(PermissionCode.BookingCreate)!,
      },
    ]);

    // Seed 2 initial branches
    const [b1, b2] = await db
      .insert(branches)
      .values([
        {
          name: 'Scenovix Banani',
          code: 'SCX-BNN',
          slug: 'scenovix-banani',
          address: 'Road 11, Banani',
          city: 'Dhaka',
          country: 'Bangladesh',
          timezone: 'Asia/Dhaka',
          currency: 'USD',
          openingTime: '09:00:00',
          closingTime: '23:30:00',
          status: 'ACTIVE',
        },
        {
          name: 'Scenovix Chittagong',
          code: 'SCX-CTG',
          slug: 'scenovix-chittagong',
          address: 'GEC Circle',
          city: 'Chittagong',
          country: 'Bangladesh',
          timezone: 'Asia/Dhaka',
          currency: 'USD',
          openingTime: '09:00:00',
          closingTime: '23:30:00',
          status: 'MAINTENANCE',
        },
      ])
      .returning();

    branch1Id = b1!.id;
    branch2Id = b2!.id;

    // Seed Super Admin, Branch Manager, and Customer
    const [saUser, bmUser, custUser] = await db
      .insert(users)
      .values([
        {
          email: 'superadmin@scenovix.local',
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
        },
        {
          email: 'manager@scenovix.local',
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
        },
        {
          email: 'customer@scenovix.local',
          status: 'ACTIVE',
          emailVerifiedAt: new Date(),
        },
      ])
      .returning();

    superAdminId = saUser!.id;

    await db.insert(userProfiles).values([
      { userId: saUser!.id, firstName: 'Root', lastName: 'Admin', displayName: 'Root Admin' },
      {
        userId: bmUser!.id,
        firstName: 'Branch',
        lastName: 'Manager',
        displayName: 'Branch Manager',
      },
      {
        userId: custUser!.id,
        firstName: 'Movie',
        lastName: 'Fan',
        displayName: 'Movie Fan',
      },
    ]);

    await db.insert(userCredentials).values([
      { userId: saUser!.id, passwordHash: adminHash },
      { userId: bmUser!.id, passwordHash: staffHash },
      { userId: custUser!.id, passwordHash: custHash },
    ]);

    await db.insert(branchEmployees).values({
      userId: bmUser!.id,
      branchId: branch1Id,
      employeeCode: 'BM-001',
      jobTitle: 'Branch Manager',
      employeeStatus: 'ACTIVE',
    });

    await db.insert(userRoles).values([
      { userId: saUser!.id, roleId: superAdminRoleId, branchId: null },
      { userId: bmUser!.id, roleId: roleMap.get(RoleCode.BranchManager)!, branchId: branch1Id },
      { userId: custUser!.id, roleId: roleMap.get(RoleCode.Customer)!, branchId: null },
    ]);

    // Authenticate all three users
    const saLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ identifier: 'superadmin@scenovix.local', password: 'AdminStrong!123' })
      .expect(200);
    superAdminAccessToken = saLogin.body.data.accessToken;

    const bmLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ identifier: 'manager@scenovix.local', password: 'StaffStrong!123' })
      .expect(200);
    branchManagerAccessToken = bmLogin.body.data.accessToken;

    const custLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/customer/login')
      .send({ identifier: 'customer@scenovix.local', password: 'CustStrong!123' })
      .expect(200);
    customerAccessToken = custLogin.body.data.accessToken;
  });

  afterAll(async () => {
    await app.close();
    await pgTest.close();
  });

  it('rejects unauthenticated, customer, and branch-manager access to Super Admin endpoints', async () => {
    await request(app.getHttpServer()).get('/api/v1/admin/dashboard/overview').expect(401);

    await request(app.getHttpServer())
      .get('/api/v1/admin/branches')
      .set('Authorization', `Bearer ${customerAccessToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/admin/branches')
      .set('Authorization', `Bearer ${branchManagerAccessToken}`)
      .send({
        name: 'Unauthorized Branch',
        code: 'SCX-BAD',
        slug: 'unauth-branch',
        country: 'Bangladesh',
        city: 'Dhaka',
        address: 'Road 1',
        timezone: 'Asia/Dhaka',
        currency: 'USD',
        openingTime: '09:00',
        closingTime: '22:00',
        operatingDays: ['MON'],
      })
      .expect(403);
  });

  it('returns real dashboard counts and zero placeholders when no showtimes or bookings exist', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/admin/dashboard/overview')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);

    expect(res.body.data.stats.totalBranches).toBe(2);
    expect(res.body.data.stats.activeBranches).toBe(1);
    expect(res.body.data.stats.totalEmployees).toBe(1);
    expect(res.body.data.stats.totalShowtimes).toBe(0);
    expect(res.body.data.stats.totalBookings).toBe(0);
    expect(res.body.data.stats.totalRevenue).toBe('0.00');
    expect(res.body.data.systemHealth.databaseConnected).toBe(true);
  });

  it('supports unlimited branch creation, unique validation, filtering, pagination, editing, and invited manager creation', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/api/v1/admin/branches')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        name: 'Scenovix Uttara Cineplex',
        code: 'SCX-UTR',
        slug: 'scenovix-uttara-cineplex',
        description: '3rd branch proving zero 2-branch cap',
        email: 'uttara@scenovix.com',
        phone: '+8801700000099',
        country: 'Bangladesh',
        city: 'Dhaka',
        area: 'Uttara Sector 7',
        address: 'Plot 88, Sonargaon Janapath',
        timezone: 'Asia/Dhaka',
        currency: 'USD',
        openingTime: '10:00',
        closingTime: '23:30',
        operatingDays: ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'],
        status: 'ACTIVE',
        newManager: {
          fullName: 'Nadia Rahman',
          email: 'nadia.uttara@scenovix.local',
          employeeCode: 'MGR-UTR-1',
        },
      })
      .expect(201);

    branch3Id = createRes.body.data.id;
    expect(createRes.body.data.code).toBe('SCX-UTR');
    expect(createRes.body.data.manager.email).toBe('nadia.uttara@scenovix.local');
    expect(JSON.stringify(createRes.body)).not.toContain('tokenHash');

    // Duplicate code -> 409 Conflict
    await request(app.getHttpServer())
      .post('/api/v1/admin/branches')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        name: 'Another Uttara',
        code: 'SCX-UTR',
        slug: 'another-uttara',
        country: 'Bangladesh',
        city: 'Dhaka',
        address: 'Road 5',
        timezone: 'Asia/Dhaka',
        currency: 'USD',
        openingTime: '10:00',
        closingTime: '22:00',
        operatingDays: ['MON'],
        status: 'ACTIVE',
      })
      .expect(409);

    // Search + Filter + Pagination
    const listRes = await request(app.getHttpServer())
      .get('/api/v1/admin/branches?page=1&limit=2&city=Dhaka&sortBy=code&sortOrder=asc')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);

    expect(listRes.body.data.meta.totalItems).toBe(2);
    expect(listRes.body.data.items.map((b: { code: string }) => b.code)).toEqual([
      'SCX-BNN',
      'SCX-UTR',
    ]);

    // Update branch
    const patchRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/branches/${branch3Id}`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ area: 'Uttara Sector 11' })
      .expect(200);

    expect(patchRes.body.data.area).toBe('Uttara Sector 11');
  });

  it('prevents archiving a branch with active showtimes or open bookings and allows clean archiving otherwise', async () => {
    // Branch 2 has no showtimes or bookings -> clean status transition to INACTIVE then ARCHIVED
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/branches/${branch2Id}/status`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ status: 'INACTIVE', reason: 'Off-season pause' })
      .expect(200);

    // Add a cinema, screen, layout version, movie, active showtime, and confirmed booking on Branch 1
    const [cinema] = await db
      .insert(cinemas)
      .values({ branchId: branch1Id, name: 'Main Hall', code: 'HALL-1' })
      .returning();
    const [screen] = await db
      .insert(screens)
      .values({
        branchId: branch1Id,
        cinemaId: cinema!.id,
        name: 'Screen 1',
        screenNumber: 1,
        screenWidth: '14.000',
        screenHeight: '7.500',
        screenPositionConfig: { centerX: 0, centerY: 0, centerZ: 0, tiltDegrees: 0 },
      })
      .returning();
    const [layoutVersion] = await db
      .insert(screenLayoutVersions)
      .values({
        screenId: screen!.id,
        versionNumber: 1,
        name: 'Standard Layout v1',
        status: 'PUBLISHED',
        totalCapacity: 50,
        layoutConfig: {
          coordinateSystem: 'NORMALIZED_TOP_LEFT',
          viewerEyeHeight: 1.2,
          rowTierRise: 0.3,
          screenElevationZ: 2.0,
        },
      })
      .returning();
    const [movie] = await db
      .insert(movies)
      .values({
        title: 'Inception',
        slug: 'inception',
        durationMinutes: 148,
        language: 'English',
      })
      .returning();
    const startTime = new Date(Date.now() + 3_600_000);
    const endTime = new Date(Date.now() + 10_000_000);
    const turnaroundEndsAt = new Date(Date.now() + 11_200_000);
    const [showtime] = await db
      .insert(showtimes)
      .values({
        branchId: branch1Id,
        screenId: screen!.id,
        movieId: movie!.id,
        layoutVersionId: layoutVersion!.id,
        startTime,
        endTime,
        turnaroundEndsAt,
        language: 'English',
        status: 'SCHEDULED',
      })
      .returning();
    await db.insert(bookings).values({
      bookingReference: 'BK-LOCK-001',
      branchId: branch1Id,
      showtimeId: showtime!.id,
      channel: 'ONLINE',
      status: 'CONFIRMED',
      subtotal: '12.00',
      totalAmount: '12.00',
    });

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/branches/${branch1Id}/status`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ status: 'ARCHIVED' })
      .expect(409);

    // Verify clean archive on Branch 2 works
    const archiveRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/branches/${branch2Id}/status`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ status: 'ARCHIVED', reason: 'Consolidated' })
      .expect(200);

    expect(archiveRes.body.data.status).toBe('ARCHIVED');
    expect(archiveRes.body.data.archivedAt).toBeTruthy();

    // Clean up temporary genre reference check (keep DB valid)
    expect(genres).toBeDefined();
  });

  it('onboards an employee with single-use encrypted invitation, prevents Super Admin assignment, transfers branches, and revokes sessions on deactivation', async () => {
    // Reject SUPER_ADMIN role via employee endpoint
    await request(app.getHttpServer())
      .post('/api/v1/admin/employees')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        fullName: 'Malicious Staff',
        email: 'bad.staff@scenovix.local',
        employeeCode: 'BAD-1',
        branchId: branch1Id,
        roleCode: RoleCode.SuperAdmin,
      })
      .expect(400);

    // Create cashier
    const empRes = await request(app.getHttpServer())
      .post('/api/v1/admin/employees')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        fullName: 'Tariq POS',
        email: 'tariq.pos@scenovix.local',
        phone: '+8801811111111',
        employeeCode: 'POS-999',
        jobTitle: 'Box Office Cashier',
        branchId: branch1Id,
        roleCode: RoleCode.Cashier,
        accountStatus: 'PENDING_VERIFICATION',
      })
      .expect(201);

    const employeeId = empRes.body.data.id;
    expect(empRes.body.data.pendingInvitation).toBeTruthy();
    expect(JSON.stringify(empRes.body)).not.toContain('tokenHash');

    // Generate known raw invite token directly in DB for deterministic e2e invite test
    const rawToken = 'deterministic-phase4-invite-token-minimum-32-chars';
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    await db
      .update(employeeInvitationTokens)
      .set({ tokenHash, expiresAt: new Date(Date.now() + 3600_000) })
      .where(eq(employeeInvitationTokens.userId, employeeId));

    // Accept invitation (single-use)
    const acceptRes = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/accept-invitation')
      .send({
        token: rawToken,
        password: 'NewStaffPassword!1',
        confirmPassword: 'NewStaffPassword!1',
      })
      .expect(200);
    expect(acceptRes.body.success).toBe(true);
    expect(acceptRes.body.message).toBeDefined();

    // Replay same token must fail
    await request(app.getHttpServer())
      .post('/api/v1/auth/employee/accept-invitation')
      .send({
        token: rawToken,
        password: 'NewStaffPassword!2',
        confirmPassword: 'NewStaffPassword!2',
      })
      .expect(400);

    // Employee can now log in
    const staffLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ identifier: 'tariq.pos@scenovix.local', password: 'NewStaffPassword!1' })
      .expect(200);
    const staffToken = staffLoginRes.body.data.accessToken;

    // Reassign employee to branch 3 & update role to BRANCH_SUPERVISOR
    const transferRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/employees/${employeeId}/branch-assignments`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        assignments: [
          { branchId: branch1Id, employeeCode: 'POS-999', jobTitle: 'Senior Cashier' },
          { branchId: branch3Id, employeeCode: 'POS-301', jobTitle: 'Floor Supervisor' },
        ],
      })
      .expect(200);
    expect(transferRes.body.data.branches).toHaveLength(2);

    const roleRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/employees/${employeeId}/roles`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ branchId: branch3Id, roleCodes: [RoleCode.BranchSupervisor] })
      .expect(200);
    expect(roleRes.body.data.roles).toContain(RoleCode.BranchSupervisor);

    // Super Admin changes branch employee password without requiring old password
    const resetPwdRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/employees/${employeeId}/password`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        newPassword: 'RotatedByAdmin!99',
        reason: 'Super Admin password reset without old password',
        revokeSessions: true,
      })
      .expect(200);
    expect(resetPwdRes.body.data.sessionsRevoked).toBe(true);

    // Prior session token and old password are now invalid; new password works immediately
    await request(app.getHttpServer())
      .get('/api/v1/auth/employee/me')
      .set('Authorization', `Bearer ${staffToken}`)
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ identifier: 'tariq.pos@scenovix.local', password: 'NewStaffPassword!1' })
      .expect(401);

    const rotatedLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ identifier: 'tariq.pos@scenovix.local', password: 'RotatedByAdmin!99' })
      .expect(200);
    const rotatedStaffToken = rotatedLoginRes.body.data.accessToken as string;

    // Deactivate employee -> revokes sessions immediately
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/employees/${employeeId}/status`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ status: 'INACTIVE', reason: 'Offboarding test' })
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/employee/me')
      .set('Authorization', `Bearer ${rotatedStaffToken}`)
      .expect(401);
  });

  it('protects SUPER_ADMIN role permissions while allowing updates on operational roles, and serves audit logs and non-secret settings', async () => {
    const permsRes = await request(app.getHttpServer())
      .get('/api/v1/admin/permissions')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);

    const firstPermId = permsRes.body.data[0].id as string;

    // Cannot modify SUPER_ADMIN role
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/roles/${superAdminRoleId}/permissions`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ permissionIds: [firstPermId] })
      .expect(403);

    // Empty permission list rejected
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/roles/${supervisorRoleId}/permissions`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ permissionIds: [] })
      .expect(400);

    // Valid update on Branch Supervisor
    const updateRoleRes = await request(app.getHttpServer())
      .patch(`/api/v1/admin/roles/${supervisorRoleId}/permissions`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ permissionIds: [firstPermId] })
      .expect(200);
    expect(updateRoleRes.body.data.permissionCount).toBe(1);

    // Audit logs query
    const logsRes = await request(app.getHttpServer())
      .get('/api/v1/admin/audit-logs?action=ADMIN_ROLE_PERMISSIONS_UPDATED')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);
    expect(logsRes.body.data.items.length).toBeGreaterThanOrEqual(1);

    // Verify recent DB audit row exists cleanly
    const [latestAudit] = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(1);
    expect(latestAudit?.actorUserId).toBe(superAdminId);

    // Settings get + update
    const settingsGet = await request(app.getHttpServer())
      .get('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);
    expect(settingsGet.body.data.notifications.providerStatus).toBe('NOT_CONFIGURED');

    const settingsPatch = await request(app.getHttpServer())
      .patch('/api/v1/admin/settings')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        general: {
          platformName: 'Scenovix Global',
          platformLogoUrl: '',
          defaultTimezone: 'Asia/Dhaka',
          defaultCurrency: 'USD',
          defaultLanguage: 'en',
        },
        regional: {
          country: 'Bangladesh',
          dateFormat: 'YYYY-MM-DD',
          timeFormat: '12h',
          currencyDisplayFormat: '$0,0.00',
        },
        platform: {
          maintenanceMode: false,
          customerRegistrationEnabled: true,
          defaultHoldDurationSeconds: 420,
          maxSeatsPerBooking: 8,
        },
        notifications: {
          emailEnabled: true,
          bookingConfirmationEnabled: true,
          employeeInviteEnabled: true,
        },
      })
      .expect(200);
    expect(settingsPatch.body.data.platform.defaultHoldDurationSeconds).toBe(420);

    // Update Admin own profile
    const profileRes = await request(app.getHttpServer())
      .patch('/api/v1/admin/profile')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ displayName: 'Principal Super Admin' })
      .expect(200);
    expect(profileRes.body.data.displayName).toBe('Principal Super Admin');
  });
});
