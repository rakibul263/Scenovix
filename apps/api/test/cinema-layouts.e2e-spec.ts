import { randomUUID } from 'node:crypto';

import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import {
  auditLogs,
  branchEmployees,
  branches,
  cinemas,
  desc,
  eq,
  permissions,
  rolePermissions,
  roles,
  type ScenovixDatabase,
  screens,
  seatCategories,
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

describe('Phase 5 Cinema Management, Screen Management & Dynamic Seat Layout Builder (e2e)', () => {
  let app: INestApplication<App>;
  let pgTest: PgliteTestInstance;
  let db: ScenovixDatabase;

  let superAdminAccessToken: string;
  let branchManagerAccessToken: string;
  let customerAccessToken: string;

  let branch1Id: string;
  let branch2Id: string;
  let cinema1Id: string;
  let screen1Id: string;
  let standardCatId: string;
  let customCatId: string;
  let v1Id: string;
  let v2Id: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'phase5-e2e-access-secret-minimum-32-chars';
    process.env.JWT_REFRESH_SECRET = 'phase5-e2e-refresh-secret-minimum-32-chars';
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

    const passwordService = app.get(PasswordService);
    const adminHash = await passwordService.hash('AdminStrong!123');
    const staffHash = await passwordService.hash('StaffStrong!123');
    const custHash = await passwordService.hash('CustStrong!123');

    const permCodes = Object.values(PermissionCode);
    const insertedPerms = await db
      .insert(permissions)
      .values(
        permCodes.map((code) => {
          const [resource = 'system', action = 'manage'] = code.split('.');
          return { code, resource, action, description: `Permission ${code}` };
        }),
      )
      .returning();

    const permMap = new Map(insertedPerms.map((p) => [p.code, p.id]));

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
        { code: RoleCode.Customer, name: 'Customer', isSystem: true, isBranchScoped: false },
      ])
      .returning();
    const roleMap = new Map(insertedRoles.map((r) => [r.code, r.id]));

    await db.insert(rolePermissions).values([
      ...insertedPerms.map((p) => ({
        roleId: roleMap.get(RoleCode.SuperAdmin)!,
        permissionId: p.id,
      })),
      {
        roleId: roleMap.get(RoleCode.BranchManager)!,
        permissionId: permMap.get(PermissionCode.CinemaView)!,
      },
      {
        roleId: roleMap.get(RoleCode.Customer)!,
        permissionId: permMap.get(PermissionCode.BookingCreate)!,
      },
    ]);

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
          name: 'Scenovix Sylhet',
          code: 'SCX-SYL',
          slug: 'scenovix-sylhet',
          address: 'Zindabazar',
          city: 'Sylhet',
          country: 'Bangladesh',
          timezone: 'Asia/Dhaka',
          currency: 'USD',
          openingTime: '09:00:00',
          closingTime: '23:30:00',
          status: 'ACTIVE',
        },
      ])
      .returning();

    branch1Id = b1!.id;
    branch2Id = b2!.id;

    const [stdCat] = await db
      .insert(seatCategories)
      .values([
        {
          code: 'STANDARD',
          name: 'Standard',
          categoryType: 'STANDARD',
          colorHex: '#64748b',
          basePriceMultiplier: '1.00',
          isAccessibleDefault: false,
          isSellable: true,
          isActive: true,
          displayOrder: 0,
        },
      ])
      .returning();
    standardCatId = stdCat!.id;

    const [saUser, bmUser, custUser] = await db
      .insert(users)
      .values([
        { email: 'superadmin@scenovix.local', status: 'ACTIVE', emailVerifiedAt: new Date() },
        { email: 'manager@scenovix.local', status: 'ACTIVE', emailVerifiedAt: new Date() },
        { email: 'customer@scenovix.local', status: 'ACTIVE', emailVerifiedAt: new Date() },
      ])
      .returning();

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
        firstName: 'Customer',
        lastName: 'User',
        displayName: 'Customer User',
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
      { userId: saUser!.id, roleId: roleMap.get(RoleCode.SuperAdmin)!, branchId: null },
      { userId: bmUser!.id, roleId: roleMap.get(RoleCode.BranchManager)!, branchId: branch1Id },
      { userId: custUser!.id, roleId: roleMap.get(RoleCode.Customer)!, branchId: null },
    ]);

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

  it('rejects unauthenticated, customer, and branch-employee access to Super Admin cinema and layout APIs', async () => {
    await request(app.getHttpServer()).get('/api/v1/admin/cinemas').expect(401);

    await request(app.getHttpServer())
      .get('/api/v1/admin/cinemas')
      .set('Authorization', `Bearer ${customerAccessToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .get('/api/v1/admin/cinemas')
      .set('Authorization', `Bearer ${branchManagerAccessToken}`)
      .expect(403);
  });

  it('supports unlimited cinema creation, duplicate code protection, editing, and hierarchical screens management', async () => {
    const c1 = await request(app.getHttpServer())
      .post('/api/v1/admin/cinemas')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        branchId: branch1Id,
        name: 'Cinema Hall A',
        code: 'HALL-A',
        locationWithinBranch: 'Level 3 North',
        status: 'ACTIVE',
      })
      .expect(201);
    cinema1Id = c1.body.data.id;
    expect(c1.body.data.code).toBe('HALL-A');

    // Duplicate cinema code within same branch -> 409
    await request(app.getHttpServer())
      .post('/api/v1/admin/cinemas')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        branchId: branch1Id,
        name: 'Cinema Hall Duplicate',
        code: 'hall-a',
      })
      .expect(409);

    // Same cinema code allowed in different branch
    await request(app.getHttpServer())
      .post('/api/v1/admin/cinemas')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        branchId: branch2Id,
        name: 'Sylhet Hall A',
        code: 'HALL-A',
      })
      .expect(201);

    // Update cinema
    const updatedC1 = await request(app.getHttpServer())
      .patch(`/api/v1/admin/cinemas/${cinema1Id}`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ locationWithinBranch: 'Level 4 Sky Wing' })
      .expect(200);
    expect(updatedC1.body.data.locationWithinBranch).toBe('Level 4 Sky Wing');

    // Mismatched branchId vs cinemaId rejected on screen creation
    await request(app.getHttpServer())
      .post('/api/v1/admin/screens')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        branchId: branch2Id,
        cinemaId: cinema1Id,
        name: 'Mismatched Screen',
        code: 'SCR-BAD',
      })
      .expect(400);

    // Create two screens under cinema1
    const s1 = await request(app.getHttpServer())
      .post('/api/v1/admin/screens')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        branchId: branch1Id,
        cinemaId: cinema1Id,
        name: 'Screen 1 IMAX',
        code: 'SCR-01',
        screenType: 'IMAX',
        orientation: 'CURVED',
      })
      .expect(201);
    screen1Id = s1.body.data.id;
    expect(s1.body.data.totalCapacity).toBe(0);

    // Duplicate screen code in same cinema -> 409
    await request(app.getHttpServer())
      .post('/api/v1/admin/screens')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        branchId: branch1Id,
        cinemaId: cinema1Id,
        name: 'Screen 1 Copy',
        code: 'scr-01',
      })
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/v1/admin/screens')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        branchId: branch1Id,
        cinemaId: cinema1Id,
        name: 'Screen 2 Lounge',
        code: 'SCR-02',
        screenType: 'CUSTOM',
        customTypeLabel: 'Boutique Bistro',
      })
      .expect(201);

    // Archiving cinema blocked while active screens exist
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/cinemas/${cinema1Id}/status`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ status: 'ARCHIVED' })
      .expect(409);
  });

  it('creates custom seat categories and saves/validates/publishes dynamic multi-section layouts with immutable versioning and concurrency protection', async () => {
    const catRes = await request(app.getHttpServer())
      .post('/api/v1/admin/seat-categories')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        code: 'SKY_RECLINER',
        name: 'Sky Recliner',
        categoryType: 'RECLINER',
        colorHex: '#8b5cf6',
        basePriceMultiplier: 2.1,
      })
      .expect(201);
    customCatId = catRes.body.data.id;

    // 1. Save valid multi-section layout draft (Left: 2 seats in A, Center: 3 seats in A + 1 non-sellable wheelchair space + 1 aisle)
    const secL = randomUUID();
    const secC = randomUUID();
    const rowLA = randomUUID();
    const rowCA = randomUUID();
    const rowCB = randomUUID();

    const draftRes = await request(app.getHttpServer())
      .put(`/api/v1/admin/screens/${screen1Id}/layout/draft`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        versionName: 'Grand Opening v1',
        stageWidth: 120,
        stageDepth: 90,
        sections: [
          {
            id: secL,
            name: 'Left Wing',
            sectionCode: 'L',
            sectionType: 'LEFT',
            displayOrder: 0,
            xPosition: 5,
            yPosition: 14,
            width: 30,
            height: 40,
            rows: [
              {
                id: rowLA,
                rowLabel: 'A',
                rowOrder: 0,
                xPosition: 8,
                yPosition: 18,
                seatSpacing: 3,
                rowSpacing: 4,
                alignment: 'CENTER',
                seats: [
                  {
                    id: randomUUID(),
                    seatNumber: 1,
                    seatLabel: 'L-A1',
                    categoryId: standardCatId,
                    xPosition: 10,
                    yPosition: 18,
                  },
                  {
                    id: randomUUID(),
                    seatNumber: 2,
                    seatLabel: 'L-A2',
                    categoryId: standardCatId,
                    xPosition: 13,
                    yPosition: 18,
                  },
                ],
              },
            ],
          },
          {
            id: secC,
            name: 'Center Skybox',
            sectionCode: 'SKY',
            sectionType: 'CUSTOM',
            customTypeLabel: 'Royal Balcony',
            displayOrder: 1,
            xPosition: 45,
            yPosition: 14,
            width: 50,
            height: 45,
            rows: [
              {
                id: rowCA,
                rowLabel: 'A',
                rowOrder: 0,
                xPosition: 48,
                yPosition: 18,
                seatSpacing: 3,
                rowSpacing: 4,
                alignment: 'CENTER',
                seats: [
                  {
                    id: randomUUID(),
                    seatNumber: 1,
                    seatLabel: 'SKY-A1',
                    categoryId: customCatId,
                    xPosition: 50,
                    yPosition: 18,
                  },
                  {
                    id: randomUUID(),
                    seatNumber: 2,
                    seatLabel: 'SKY-A2',
                    categoryId: customCatId,
                    xPosition: 53,
                    yPosition: 18,
                  },
                  {
                    id: randomUUID(),
                    seatNumber: 3,
                    seatLabel: 'SKY-A3',
                    categoryId: customCatId,
                    xPosition: 56,
                    yPosition: 18,
                  },
                ],
              },
              {
                id: rowCB,
                rowLabel: 'B',
                rowOrder: 1,
                xPosition: 48,
                yPosition: 24,
                seatSpacing: 3,
                rowSpacing: 4,
                alignment: 'CENTER',
                seats: [
                  {
                    id: randomUUID(),
                    seatNumber: 1,
                    seatLabel: 'SKY-W1',
                    categoryId: standardCatId,
                    xPosition: 50,
                    yPosition: 24,
                    isAccessible: true,
                    isSellable: false,
                    accessibilityType: 'WHEELCHAIR_SPACE',
                    companionSeatLabel: 'SKY-A1',
                  },
                ],
              },
            ],
          },
        ],
        elements: [
          {
            id: randomUUID(),
            elementType: 'AISLE',
            label: 'Center Aisle',
            orientation: 'VERTICAL',
            xPosition: 37,
            yPosition: 14,
            width: 5,
            height: 45,
          },
        ],
      })
      .expect(200);

    expect(draftRes.body.data.draftVersion.capacitySummary.totalSellableSeats).toBe(5);
    expect(draftRes.body.data.draftVersion.capacitySummary.nonSellableSeats).toBe(1);
    expect(draftRes.body.data.draftVersion.capacitySummary.aisleAndElementCount).toBe(1);
    const draftLock1 = draftRes.body.data.draftVersion.version.lockVersion as number;

    // 2. Concurrent stale expectedLockVersion -> 409 Conflict
    await request(app.getHttpServer())
      .put(`/api/v1/admin/screens/${screen1Id}/layout/draft`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        expectedLockVersion: draftLock1 + 99,
        sections: draftRes.body.data.draftVersion.sections,
        elements: [],
      })
      .expect(409);

    // 3. Publish v1 cleanly
    const pub1 = await request(app.getHttpServer())
      .post(`/api/v1/admin/screens/${screen1Id}/layout/publish`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ expectedLockVersion: draftLock1, notes: 'Initial launch' })
      .expect(200);

    v1Id = pub1.body.data.currentPublishedVersion.version.id;
    expect(pub1.body.data.currentPublishedVersion.version.versionNumber).toBe(1);
    expect(pub1.body.data.currentPublishedVersion.version.isCurrentPublished).toBe(true);
    expect(pub1.body.data.draftVersion).toBeNull();
    expect(pub1.body.data.publicationHistory).toHaveLength(1);

    // Concurrent second publish attempt with stale lock must fail cleanly with 409
    await request(app.getHttpServer())
      .post(`/api/v1/admin/screens/${screen1Id}/layout/publish`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ expectedLockVersion: draftLock1 })
      .expect(409);

    // Verify Screen detail capacity reflects calculated sellable count (5)
    const screenDetail = await request(app.getHttpServer())
      .get(`/api/v1/admin/screens/${screen1Id}`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);
    expect(screenDetail.body.data.totalCapacity).toBe(5);

    // Verify custom category cannot be deactivated while used by active published seats
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/seat-categories/${customCatId}/status`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ isActive: false })
      .expect(409);

    // 4. Editing after publish forks a brand new DRAFT v2 without touching v1
    const baseSections = pub1.body.data.currentPublishedVersion.sections as Array<{
      id: string;
      name: string;
      sectionCode: string;
      sectionType: string;
      displayOrder: number;
      xPosition: number;
      yPosition: number;
      width: number;
      height: number;
      rows: Array<{
        id: string;
        rowLabel: string;
        rowOrder: number;
        xPosition: number;
        yPosition: number;
        seats: Array<Record<string, unknown>>;
      }>;
    }>;

    // Add 1 more seat to Left Wing Row A -> now 6 sellable seats in v2
    baseSections[0]!.rows[0]!.seats.push({
      id: randomUUID(),
      seatNumber: 3,
      seatLabel: 'L-A3',
      categoryId: standardCatId,
      xPosition: 16,
      yPosition: 18,
    });

    const draftV2 = await request(app.getHttpServer())
      .put(`/api/v1/admin/screens/${screen1Id}/layout/draft`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        versionName: 'Expanded Wing v2',
        sections: baseSections,
        elements: pub1.body.data.currentPublishedVersion.elements,
      })
      .expect(200);

    expect(draftV2.body.data.draftVersion.version.versionNumber).toBe(2);
    expect(draftV2.body.data.draftVersion.version.sourceVersionId).toBe(v1Id);

    const pub2 = await request(app.getHttpServer())
      .post(`/api/v1/admin/screens/${screen1Id}/layout/publish`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ notes: 'Expanded capacity to 6 seats' })
      .expect(200);

    v2Id = pub2.body.data.currentPublishedVersion.version.id;
    expect(pub2.body.data.currentPublishedVersion.version.versionNumber).toBe(2);
    expect(pub2.body.data.currentPublishedVersion.capacitySummary.totalSellableSeats).toBe(6);

    // Historical v1 remains completely immutable and intact with 5 sellable seats!
    const historicalV1 = await request(app.getHttpServer())
      .get(`/api/v1/admin/screens/${screen1Id}/layout/versions/${v1Id}`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);
    expect(historicalV1.body.data.version.isCurrentPublished).toBe(false);
    expect(historicalV1.body.data.capacitySummary.totalSellableSeats).toBe(5);

    const v2Snapshot = await request(app.getHttpServer())
      .get(`/api/v1/admin/screens/${screen1Id}/layout/versions/${v2Id}`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);
    expect(v2Snapshot.body.data.capacitySummary.totalSellableSeats).toBe(6);

    // Verify audit logs recorded ADMIN_LAYOUT_PUBLISHED
    const [latestLog] = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(1);
    expect(latestLog?.action).toBe('ADMIN_LAYOUT_PUBLISHED');

    // Confirm screen row in DB still exists cleanly
    const [dbScreen] = await db.select().from(screens).where(eq(screens.id, screen1Id)).limit(1);
    expect(dbScreen?.id).toBe(screen1Id);
    const [dbCinema] = await db.select().from(cinemas).where(eq(cinemas.id, cinema1Id)).limit(1);
    expect(dbCinema?.id).toBe(cinema1Id);
  });

  it('rejects malformed layouts overlapping seats and aisles during draft save or publish', async () => {
    const secId = randomUUID();
    const rowId = randomUUID();

    // Draft with overlapping seats + aisle on top of seat saves structural IDs but fails publish validation
    const invalidDraft = await request(app.getHttpServer())
      .put(`/api/v1/admin/screens/${screen1Id}/layout/draft`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        sections: [
          {
            id: secId,
            name: 'Overlap Section',
            sectionCode: 'OV',
            sectionType: 'CENTER',
            displayOrder: 0,
            xPosition: 5,
            yPosition: 10,
            width: 40,
            height: 40,
            rows: [
              {
                id: rowId,
                rowLabel: 'A',
                rowOrder: 0,
                xPosition: 10,
                yPosition: 15,
                seats: [
                  {
                    id: randomUUID(),
                    seatNumber: 1,
                    seatLabel: 'OV-A1',
                    categoryId: standardCatId,
                    xPosition: 15,
                    yPosition: 15,
                  },
                  {
                    id: randomUUID(),
                    seatNumber: 2,
                    seatLabel: 'OV-A2',
                    categoryId: standardCatId,
                    xPosition: 15.1,
                    yPosition: 15.1,
                  },
                ],
              },
            ],
          },
        ],
        elements: [
          {
            id: randomUUID(),
            elementType: 'AISLE',
            label: 'Bad Aisle',
            orientation: 'VERTICAL',
            xPosition: 14,
            yPosition: 12,
            width: 3,
            height: 12,
          },
        ],
      })
      .expect(200);

    expect(invalidDraft.body.data.validation.valid).toBe(false);

    const validateRes = await request(app.getHttpServer())
      .get(`/api/v1/admin/screens/${screen1Id}/layout/validate`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);
    expect(validateRes.body.data.valid).toBe(false);
    expect(validateRes.body.data.errors.map((e: { code: string }) => e.code)).toEqual(
      expect.arrayContaining(['OVERLAPPING_SEATS', 'AISLE_SEAT_OVERLAP']),
    );

    await request(app.getHttpServer())
      .post(`/api/v1/admin/screens/${screen1Id}/layout/publish`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({})
      .expect(400);
  });
});
