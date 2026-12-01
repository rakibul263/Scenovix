import { createHash } from 'node:crypto';

import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  branchEmployees,
  branches,
  emailVerificationTokens,
  eq,
  passwordResetTokens,
  permissions,
  rolePermissions,
  roles,
  type ScenovixDatabase,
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

function parseCookies(setCookieHeader: string[] | string | undefined): Record<string, string> {
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : setCookieHeader
      ? [setCookieHeader]
      : [];
  const result: Record<string, string> = {};
  for (const raw of list) {
    const pair = raw.split(';')[0];
    if (!pair) continue;
    const eqIdx = pair.indexOf('=');
    if (eqIdx <= 0) continue;
    result[pair.slice(0, eqIdx).trim()] = decodeURIComponent(pair.slice(eqIdx + 1).trim());
  }
  return result;
}

describe('Phase 3 Authentication, RBAC & Branch Isolation (e2e)', () => {
  let app: INestApplication<App>;
  let pgTest: PgliteTestInstance;
  let db: ScenovixDatabase;
  let passwordService: PasswordService;

  let branch1Id: string;
  let branch2Id: string;
  let superAdminId: string;
  let inactiveUserId: string;
  let unassignedEmployeeEmail: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'e2e-test-access-secret-minimum-32-chars-value';
    process.env.JWT_REFRESH_SECRET = 'e2e-test-refresh-secret-minimum-32-chars-value';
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
    app.enableCors({
      origin: appCfg.corsOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token'],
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
    passwordService = app.get(PasswordService);

    // Seed RBAC & multi-branch test fixtures into PGlite PostgreSQL
    const roleRows = await db
      .insert(roles)
      .values([
        { code: RoleCode.SuperAdmin, name: 'Super Admin', isBranchScoped: false },
        { code: RoleCode.BranchManager, name: 'Branch Manager', isBranchScoped: true },
        { code: RoleCode.BranchSupervisor, name: 'Branch Supervisor', isBranchScoped: true },
        { code: RoleCode.Cashier, name: 'Cashier', isBranchScoped: true },
        { code: RoleCode.TicketOperator, name: 'Ticket Operator', isBranchScoped: true },
        { code: RoleCode.Customer, name: 'Customer', isBranchScoped: false },
      ])
      .returning();
    const roleMap = new Map(roleRows.map((r) => [r.code, r.id]));

    const allPermCodes = Object.values(PermissionCode);
    const permRows = await db
      .insert(permissions)
      .values(
        allPermCodes.map((code) => {
          const [resource = 'system', action = 'manage'] = code.split('.');
          return { code, resource, action };
        }),
      )
      .returning();
    const permMap = new Map(permRows.map((p) => [p.code, p.id]));

    await db.insert(rolePermissions).values([
      ...allPermCodes.map((code) => ({
        roleId: roleMap.get(RoleCode.SuperAdmin)!,
        permissionId: permMap.get(code)!,
      })),
      ...[PermissionCode.BranchView, PermissionCode.BookingCreate, PermissionCode.TicketSell].map(
        (code) => ({
          roleId: roleMap.get(RoleCode.Cashier)!,
          permissionId: permMap.get(code)!,
        }),
      ),
      ...[PermissionCode.BranchView, PermissionCode.EmployeeView].map((code) => ({
        roleId: roleMap.get(RoleCode.BranchManager)!,
        permissionId: permMap.get(code)!,
      })),
      ...[PermissionCode.BranchView, PermissionCode.BookingCreate].map((code) => ({
        roleId: roleMap.get(RoleCode.Customer)!,
        permissionId: permMap.get(code)!,
      })),
    ]);

    const [b1, b2] = await db
      .insert(branches)
      .values([
        {
          name: 'Scenovix Branch 01',
          code: 'BR-01',
          slug: 'scenovix-branch-01',
          address: '100 Main St',
          city: 'New York',
          country: 'US',
          openingTime: '09:00:00',
          closingTime: '23:00:00',
          timezone: 'America/New_York',
          currency: 'USD',
        },
        {
          name: 'Scenovix Branch 02',
          code: 'BR-02',
          slug: 'scenovix-branch-02',
          address: '200 High St',
          city: 'London',
          country: 'GB',
          openingTime: '09:00:00',
          closingTime: '23:00:00',
          timezone: 'Europe/London',
          currency: 'GBP',
        },
      ])
      .returning();
    branch1Id = b1!.id;
    branch2Id = b2!.id;

    const commonPasswordHash = await passwordService.hash('Scenovix!2026');

    const createAccount = async (input: {
      email: string;
      firstName: string;
      lastName: string;
      role: RoleCode;
      branchId?: string;
      empCode?: string;
      status?: 'ACTIVE' | 'INACTIVE';
    }) => {
      const [u] = await db
        .insert(users)
        .values({
          email: input.email,
          status: input.status ?? 'ACTIVE',
          emailVerifiedAt: new Date(),
        })
        .returning();

      await db.insert(userProfiles).values({
        userId: u!.id,
        firstName: input.firstName,
        lastName: input.lastName,
        displayName: `${input.firstName} ${input.lastName}`,
      });

      await db.insert(userCredentials).values({
        userId: u!.id,
        passwordHash: commonPasswordHash,
        passwordAlgorithm: 'argon2id',
      });

      await db.insert(userRoles).values({
        userId: u!.id,
        roleId: roleMap.get(input.role)!,
        branchId: input.branchId ?? null,
      });

      if (input.branchId && input.empCode) {
        await db.insert(branchEmployees).values({
          userId: u!.id,
          branchId: input.branchId,
          employeeCode: input.empCode,
          employeeStatus: 'ACTIVE',
        });
      }

      return u!.id;
    };

    superAdminId = await createAccount({
      email: 'superadmin@scenovix.local',
      firstName: 'Super',
      lastName: 'Admin',
      role: RoleCode.SuperAdmin,
    });

    await createAccount({
      email: 'cashier.b1@scenovix.local',
      firstName: 'BranchOne',
      lastName: 'Cashier',
      role: RoleCode.Cashier,
      branchId: branch1Id,
      empCode: 'EMP-01-A',
    });

    await createAccount({
      email: 'cashier.b2@scenovix.local',
      firstName: 'BranchTwo',
      lastName: 'Cashier',
      role: RoleCode.Cashier,
      branchId: branch2Id,
      empCode: 'EMP-02-A',
    });

    inactiveUserId = await createAccount({
      email: 'inactive.customer@scenovix.local',
      firstName: 'Inactive',
      lastName: 'User',
      role: RoleCode.Customer,
      status: 'INACTIVE',
    });

    unassignedEmployeeEmail = 'unassigned.staff@scenovix.local';
    await createAccount({
      email: unassignedEmployeeEmail,
      firstName: 'Unassigned',
      lastName: 'Staff',
      role: RoleCode.Cashier,
      branchId: branch1Id,
    });
    // Ensure branchEmployees has NO record for unassigned staff (only userRoles)
    const [unassignedUser] = await db
      .select()
      .from(users)
      .where(eq(users.email, unassignedEmployeeEmail))
      .limit(1);
    await db.delete(branchEmployees).where(eq(branchEmployees.userId, unassignedUser!.id));
  }, 60_000);

  afterAll(async () => {
    if (app) {
      await app.close();
    }
    if (pgTest) {
      await pgTest.close();
    }
  }, 15_000);

  it('registers customer with CUSTOMER role only, hashes password with Argon2id, and rejects duplicates or role injection', async () => {
    // Reject extra role field
    await request(app.getHttpServer())
      .post('/api/v1/auth/customer/register')
      .send({
        fullName: 'Evil User',
        email: 'evil@example.com',
        password: 'Password!123',
        confirmPassword: 'Password!123',
        role: 'SUPER_ADMIN',
      })
      .expect(400);

    // Valid customer registration
    const regRes = await request(app.getHttpServer())
      .post('/api/v1/auth/customer/register')
      .send({
        fullName: 'Alice Cinema',
        email: 'alice@example.com',
        phone: '+15551234567',
        password: 'Password!123',
        confirmPassword: 'Password!123',
      })
      .expect(201);

    expect(regRes.body.data.user.roles).toEqual([RoleCode.Customer]);
    expect(regRes.body.data.user.passwordHash).toBeUndefined();

    // Password stored as Argon2id hash in DB
    const [cred] = await db
      .select()
      .from(userCredentials)
      .where(eq(userCredentials.userId, regRes.body.data.user.id))
      .limit(1);
    expect(cred?.passwordHash.startsWith('$argon2id$')).toBe(true);
    expect(cred?.passwordHash).not.toContain('Password!123');

    // Duplicate email rejected
    await request(app.getHttpServer())
      .post('/api/v1/auth/customer/register')
      .send({
        fullName: 'Alice Clone',
        email: 'ALICE@example.com',
        password: 'Password!123',
        confirmPassword: 'Password!123',
      })
      .expect(409);

    // Email verification token works
    const [vTokenRow] = await db
      .select()
      .from(emailVerificationTokens)
      .where(eq(emailVerificationTokens.userId, regRes.body.data.user.id))
      .limit(1);
    expect(vTokenRow).toBeDefined();
  });

  it('enforces login validation, rejects inactive accounts, and protects unauthenticated endpoints (401)', async () => {
    await request(app.getHttpServer()).get('/api/v1/auth/customer/me').expect(401);

    // Invalid password
    await request(app.getHttpServer())
      .post('/api/v1/auth/customer/login')
      .send({ identifier: 'alice@example.com', password: 'WrongPassword!1' })
      .expect(401);

    // Inactive account rejected
    await request(app.getHttpServer())
      .post('/api/v1/auth/customer/login')
      .send({ identifier: 'inactive.customer@scenovix.local', password: 'Scenovix!2026' })
      .expect(401);
    expect(inactiveUserId).toBeDefined();

    // Unassigned employee rejected
    await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ identifier: unassignedEmployeeEmail, password: 'Scenovix!2026' })
      .expect(403);
  });

  it('supports customer login, CSRF checks, refresh rotation, reuse detection, logout, and logout-all', async () => {
    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/customer/login')
      .set('Origin', 'http://localhost:3000')
      .send({ identifier: 'alice@example.com', password: 'Password!123' })
      .expect(200);

    expect(loginRes.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    const cookies1 = parseCookies(loginRes.headers['set-cookie']);
    expect(cookies1.scenovix_refresh_token).toBeDefined();
    expect(cookies1.scenovix_csrf_token).toBeDefined();
    const accessToken1 = loginRes.body.data.accessToken as string;

    // Customer /me works
    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/customer/me')
      .set('Authorization', `Bearer ${accessToken1}`)
      .expect(200);
    expect(meRes.body.data.email).toBe('alice@example.com');
    expect(meRes.body.data.passwordHash).toBeUndefined();

    // Customer cannot access admin or branch endpoints (403)
    await request(app.getHttpServer())
      .get('/api/v1/auth/admin/me')
      .set('Authorization', `Bearer ${accessToken1}`)
      .expect(403);
    await request(app.getHttpServer())
      .get(`/api/v1/branches/${branch1Id}/access-context`)
      .set('Authorization', `Bearer ${accessToken1}`)
      .expect(403);

    // CSRF protection rejects refresh without X-CSRF-Token
    await request(app.getHttpServer())
      .post('/api/v1/auth/customer/refresh')
      .set(
        'Cookie',
        `scenovix_refresh_token=${cookies1.scenovix_refresh_token}; scenovix_csrf_token=${cookies1.scenovix_csrf_token}`,
      )
      .expect(403);

    // Untrusted origin rejected by CSRF guard
    await request(app.getHttpServer())
      .post('/api/v1/auth/customer/refresh')
      .set('Origin', 'https://evil.example.com')
      .set(
        'Cookie',
        `scenovix_refresh_token=${cookies1.scenovix_refresh_token}; scenovix_csrf_token=${cookies1.scenovix_csrf_token}`,
      )
      .set('X-CSRF-Token', cookies1.scenovix_csrf_token!)
      .expect(403);

    // Valid refresh rotation works
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/customer/refresh')
      .set(
        'Cookie',
        `scenovix_refresh_token=${cookies1.scenovix_refresh_token}; scenovix_csrf_token=${cookies1.scenovix_csrf_token}`,
      )
      .set('X-CSRF-Token', cookies1.scenovix_csrf_token!)
      .expect(200);

    const cookies2 = parseCookies(refreshRes.headers['set-cookie']);
    expect(cookies2.scenovix_refresh_token).not.toBe(cookies1.scenovix_refresh_token);

    // Reuse detection: replaying cookies1 revokes family & session!
    await request(app.getHttpServer())
      .post('/api/v1/auth/customer/refresh')
      .set(
        'Cookie',
        `scenovix_refresh_token=${cookies1.scenovix_refresh_token}; scenovix_csrf_token=${cookies1.scenovix_csrf_token}`,
      )
      .set('X-CSRF-Token', cookies1.scenovix_csrf_token!)
      .expect(401);

    // Revoked session's access token is now rejected immediately (401)
    await request(app.getHttpServer())
      .get('/api/v1/auth/customer/me')
      .set('Authorization', `Bearer ${refreshRes.body.data.accessToken}`)
      .expect(401);

    // Login again and test logout & logout-all
    const login2 = await request(app.getHttpServer())
      .post('/api/v1/auth/customer/login')
      .send({ identifier: 'alice@example.com', password: 'Password!123' })
      .expect(200);
    const c2 = parseCookies(login2.headers['set-cookie']);

    await request(app.getHttpServer())
      .post('/api/v1/auth/customer/logout')
      .set(
        'Cookie',
        `scenovix_refresh_token=${c2.scenovix_refresh_token}; scenovix_csrf_token=${c2.scenovix_csrf_token}`,
      )
      .set('X-CSRF-Token', c2.scenovix_csrf_token!)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/customer/me')
      .set('Authorization', `Bearer ${login2.body.data.accessToken}`)
      .expect(401);

    // Multi-session logout-all
    const sA = await request(app.getHttpServer())
      .post('/api/v1/auth/customer/login')
      .send({ identifier: 'alice@example.com', password: 'Password!123' })
      .expect(200);
    const sB = await request(app.getHttpServer())
      .post('/api/v1/auth/customer/login')
      .send({ identifier: 'alice@example.com', password: 'Password!123' })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/auth/logout-all')
      .set('Authorization', `Bearer ${sA.body.data.accessToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .get('/api/v1/auth/customer/me')
      .set('Authorization', `Bearer ${sB.body.data.accessToken}`)
      .expect(401);
  });

  it('enforces branch isolation for employees and global access for SUPER_ADMIN', async () => {
    // Branch 01 cashier login
    const b1Login = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ identifier: 'cashier.b1@scenovix.local', password: 'Scenovix!2026' })
      .expect(200);
    const b1Token = b1Login.body.data.accessToken as string;

    // Branch 02 cashier login
    const b2Login = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ identifier: 'cashier.b2@scenovix.local', password: 'Scenovix!2026' })
      .expect(200);
    const b2Token = b2Login.body.data.accessToken as string;

    // Branch 01 employee accesses Branch 01 -> 200; Branch 02 -> 403
    await request(app.getHttpServer())
      .get(`/api/v1/branches/${branch1Id}/access-context`)
      .set('Authorization', `Bearer ${b1Token}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/branches/${branch2Id}/access-context`)
      .set('Authorization', `Bearer ${b1Token}`)
      .expect(403);

    // Branch 02 employee accesses Branch 02 -> 200; Branch 01 -> 403
    await request(app.getHttpServer())
      .get(`/api/v1/branches/${branch2Id}/access-context`)
      .set('Authorization', `Bearer ${b2Token}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/branches/${branch1Id}/access-context`)
      .set('Authorization', `Bearer ${b2Token}`)
      .expect(403);

    // Cashier cannot access Super Admin endpoints (403)
    await request(app.getHttpServer())
      .get('/api/v1/auth/admin/me')
      .set('Authorization', `Bearer ${b1Token}`)
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/users/${inactiveUserId}/restore`)
      .set('Authorization', `Bearer ${b1Token}`)
      .expect(403);

    // Super Admin login succeeds and accesses all branches + global audit logs + protects last SUPER_ADMIN
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ identifier: 'superadmin@scenovix.local', password: 'Scenovix!2026' })
      .expect(200);
    const adminToken = adminLogin.body.data.accessToken as string;

    await request(app.getHttpServer())
      .get(`/api/v1/branches/${branch1Id}/access-context`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    await request(app.getHttpServer())
      .get(`/api/v1/branches/${branch2Id}/access-context`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);

    // Last active SUPER_ADMIN cannot be deactivated
    await request(app.getHttpServer())
      .post(`/api/v1/users/${superAdminId}/deactivate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(400);

    const logsRes = await request(app.getHttpServer())
      .get('/api/v1/audit/logs')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    const actions = (logsRes.body.data as Array<{ action: string }>).map((l) => l.action);
    expect(actions).toContain('CUSTOMER_REGISTERED');
    expect(actions).toContain('REFRESH_TOKEN_REUSE_DETECTED');
    expect(actions).toContain('UNAUTHORIZED_BRANCH_ACCESS_ATTEMPT');
    expect(actions).toContain('LOGIN_SUCCESS');
    expect(JSON.stringify(logsRes.body.data)).not.toContain('Password!123');
    expect(JSON.stringify(logsRes.body.data)).not.toContain('Scenovix!2026');
  });

  it('enforces password reset expiration, single-use consumption, and session invalidation', async () => {
    const loginBeforeReset = await request(app.getHttpServer())
      .post('/api/v1/auth/customer/login')
      .send({ identifier: 'alice@example.com', password: 'Password!123' })
      .expect(200);

    // Uniform forgot-password response (no user enumeration)
    const unknownRes = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'does-not-exist@example.com' })
      .expect(200);
    const knownRes = await request(app.getHttpServer())
      .post('/api/v1/auth/forgot-password')
      .send({ email: 'alice@example.com' })
      .expect(200);
    expect(unknownRes.body.message).toBe(knownRes.body.message);

    // Insert deterministic expired token and valid single-use token
    const expiredRaw = 'expired-reset-token-value-1234567890';
    const validRaw = 'valid-reset-token-value-123456789012';
    const hash = (t: string) => createHash('sha256').update(t).digest('hex');

    await db.insert(passwordResetTokens).values([
      {
        userId: loginBeforeReset.body.data.user.id,
        tokenHash: hash(expiredRaw),
        expiresAt: new Date(Date.now() - 60_000),
      },
      {
        userId: loginBeforeReset.body.data.user.id,
        tokenHash: hash(validRaw),
        expiresAt: new Date(Date.now() + 30 * 60_000),
      },
    ]);

    // Expired reset token fails
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({
        token: expiredRaw,
        password: 'NewPassword!456',
        confirmPassword: 'NewPassword!456',
      })
      .expect(400);

    // Valid reset token succeeds
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({
        token: validRaw,
        password: 'NewPassword!456',
        confirmPassword: 'NewPassword!456',
      })
      .expect(200);

    // Single-use: cannot reuse reset token
    await request(app.getHttpServer())
      .post('/api/v1/auth/reset-password')
      .send({
        token: validRaw,
        password: 'AnotherPassword!789',
        confirmPassword: 'AnotherPassword!789',
      })
      .expect(400);

    // Prior session invalidated after reset
    await request(app.getHttpServer())
      .get('/api/v1/auth/customer/me')
      .set('Authorization', `Bearer ${loginBeforeReset.body.data.accessToken}`)
      .expect(401);

    // Login with new password succeeds
    await request(app.getHttpServer())
      .post('/api/v1/auth/customer/login')
      .send({ identifier: 'alice@example.com', password: 'NewPassword!456' })
      .expect(200);
  });
});
