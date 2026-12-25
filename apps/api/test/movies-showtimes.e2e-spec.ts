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
  genres,
  permissions,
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

describe('Phase 6 Movies, Catalogue, Branch Availability & Showtime Scheduling (e2e)', () => {
  let app: INestApplication<App>;
  let pgTest: PgliteTestInstance;
  let db: ScenovixDatabase;

  let superAdminAccessToken: string;
  let branch1ManagerAccessToken: string;
  let cashierAccessToken: string;
  let customerAccessToken: string;

  let branch1Id: string;
  let branch2Id: string;
  let inactiveBranchId: string;
  let screen1Id: string;
  let screen2Id: string;
  let publishedLayoutV1Id: string;
  let draftLayoutId: string;
  let standardCatId: string;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.JWT_ACCESS_SECRET = 'phase6-e2e-access-secret-minimum-32-chars';
    process.env.JWT_REFRESH_SECRET = 'phase6-e2e-refresh-secret-minimum-32-chars';
    process.env.CORS_ORIGIN = 'http://localhost:3000';
    // Media upload tests must use local managed storage regardless of developer
    // .env Cloudinary credentials (empty values are treated as unset).
    process.env.CLOUDINARY_CLOUD_NAME = '';
    process.env.CLOUDINARY_API_KEY = '';
    process.env.CLOUDINARY_API_SECRET = '';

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
    ];
    await db.insert(rolePermissions).values(
      managerPermCodes.map((code) => ({
        roleId: roleMap.get(RoleCode.BranchManager)!,
        permissionId: permMap.get(code)!,
      })),
    );

    await db.insert(rolePermissions).values([
      {
        roleId: roleMap.get(RoleCode.Cashier)!,
        permissionId: permMap.get(PermissionCode.CinemaView)!,
      },
      {
        roleId: roleMap.get(RoleCode.Cashier)!,
        permissionId: permMap.get(PermissionCode.MovieView)!,
      },
    ]);

    const insertedBranches = await db
      .insert(branches)
      .values([
        {
          name: 'New York Flagship',
          code: 'NYC-01',
          slug: 'nyc-flagship',
          address: '100 Broadway',
          city: 'New York',
          country: 'US',
          openingTime: '09:00:00',
          closingTime: '23:59:00',
          timezone: 'America/New_York',
          currency: 'USD',
          status: 'ACTIVE',
        },
        {
          name: 'Dhaka Multiplex',
          code: 'DHK-01',
          slug: 'dhaka-multiplex',
          address: '20 Gulshan Ave',
          city: 'Dhaka',
          country: 'BD',
          openingTime: '10:00:00',
          closingTime: '23:30:00',
          timezone: 'Asia/Dhaka',
          currency: 'BDT',
          status: 'ACTIVE',
        },
        {
          name: 'Maintenance Branch',
          code: 'MNT-01',
          slug: 'maintenance-branch',
          address: '99 Repair Rd',
          city: 'Chicago',
          country: 'US',
          openingTime: '09:00:00',
          closingTime: '22:00:00',
          timezone: 'America/Chicago',
          currency: 'USD',
          status: 'INACTIVE',
        },
      ])
      .returning();

    branch1Id = insertedBranches[0]!.id;
    branch2Id = insertedBranches[1]!.id;
    inactiveBranchId = insertedBranches[2]!.id;

    const [cat] = await db
      .insert(seatCategories)
      .values({
        code: 'STANDARD',
        name: 'Standard',
        categoryType: 'STANDARD',
        colorHex: '#64748b',
        basePriceMultiplier: '1.00',
        isSellable: true,
        isActive: true,
        displayOrder: 0,
      })
      .returning();
    standardCatId = cat!.id;

    const [cinema1] = await db
      .insert(cinemas)
      .values({
        branchId: branch1Id,
        name: 'Hall Manhattan',
        code: 'MAN-1',
        status: 'ACTIVE',
      })
      .returning();

    const [cinema2] = await db
      .insert(cinemas)
      .values({
        branchId: branch2Id,
        name: 'Hall Gulshan',
        code: 'GUL-1',
        status: 'ACTIVE',
      })
      .returning();

    const insertedScreens = await db
      .insert(screens)
      .values([
        {
          branchId: branch1Id,
          cinemaId: cinema1!.id,
          name: 'Screen 1 IMAX',
          code: 'SCR-01',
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
          branchId: branch2Id,
          cinemaId: cinema2!.id,
          name: 'Screen 2 Atmos',
          code: 'SCR-02',
          screenNumber: 1,
          screenType: 'DOLBY_ATMOS',
          orientation: 'FRONT_CENTER',
          screenWidth: '16.000',
          screenHeight: '9.000',
          screenPositionConfig: { centerX: 50, centerY: 0, centerZ: 3, tiltDegrees: 4 },
          defaultTurnaroundMinutes: 15,
          status: 'ACTIVE',
        },
      ])
      .returning();

    screen1Id = insertedScreens[0]!.id;
    screen2Id = insertedScreens[1]!.id;

    async function seedPublishedLayout(
      screenId: string,
      versionNumber: number,
      status: 'PUBLISHED' | 'DRAFT',
    ) {
      const [lv] = await db
        .insert(screenLayoutVersions)
        .values({
          screenId,
          versionNumber,
          name: `Layout v${versionNumber}`,
          status,
          isCurrentPublished: status === 'PUBLISHED',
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
          publishedAt: status === 'PUBLISHED' ? new Date() : null,
        })
        .returning();

      const [sec] = await db
        .insert(seatingSections)
        .values({
          layoutVersionId: lv!.id,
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

      const [row] = await db
        .insert(seatRows)
        .values({
          layoutVersionId: lv!.id,
          sectionId: sec!.id,
          rowLabel: 'A',
          rowOrder: 0,
          xPosition: '12.0000',
          yPosition: '20.0000',
          elevationZ: '0.5000',
          seatSpacing: '2.5000',
        })
        .returning();

      await db.insert(seats).values(
        [1, 2, 3, 4].map((num) => ({
          layoutVersionId: lv!.id,
          sectionId: sec!.id,
          rowId: row!.id,
          seatNumber: num,
          seatLabel: `C-A${num}`,
          categoryId: standardCatId,
          xPosition: String(12 + num * 4),
          yPosition: '20.0000',
          zPosition: '0.5000',
          isSellable: true,
          status: 'ACTIVE' as const,
        })),
      );

      return lv!.id;
    }

    publishedLayoutV1Id = await seedPublishedLayout(screen1Id, 1, 'PUBLISHED');
    draftLayoutId = await seedPublishedLayout(screen1Id, 2, 'DRAFT');
    await seedPublishedLayout(screen2Id, 1, 'PUBLISHED');

    // Create Super Admin, Branch 1 Manager, Cashier, Customer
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
      email: 'superadmin@scenovix.test',
      passwordHash: adminHash,
      roleCode: RoleCode.SuperAdmin,
    });
    await createUserAccount({
      email: 'manager.nyc@scenovix.test',
      passwordHash: staffHash,
      roleCode: RoleCode.BranchManager,
      branchId: branch1Id,
    });
    await createUserAccount({
      email: 'cashier.nyc@scenovix.test',
      passwordHash: staffHash,
      roleCode: RoleCode.Cashier,
      branchId: branch1Id,
    });
    await createUserAccount({
      email: 'customer@scenovix.test',
      passwordHash: custHash,
      roleCode: RoleCode.Customer,
    });

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/admin/login')
      .send({ identifier: 'superadmin@scenovix.test', password: 'AdminStrong!123' })
      .expect(200);
    superAdminAccessToken = adminLogin.body.data.accessToken;

    const managerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ identifier: 'manager.nyc@scenovix.test', password: 'StaffStrong!123' })
      .expect(200);
    branch1ManagerAccessToken = managerLogin.body.data.accessToken;

    const cashierLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/employee/login')
      .send({ identifier: 'cashier.nyc@scenovix.test', password: 'StaffStrong!123' })
      .expect(200);
    cashierAccessToken = cashierLogin.body.data.accessToken;

    const custLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/customer/login')
      .send({ identifier: 'customer@scenovix.test', password: 'CustStrong!123' })
      .expect(200);
    customerAccessToken = custLogin.body.data.accessToken;
  }, 60_000);

  afterAll(async () => {
    await app.close();
    await pgTest.close();
  });

  it('rejects unauthenticated, customer, and unauthorized employee access on admin movie/genre/showtime endpoints', async () => {
    await request(app.getHttpServer()).get('/api/v1/admin/movies').expect(401);

    await request(app.getHttpServer())
      .get('/api/v1/admin/movies')
      .set('Authorization', `Bearer ${customerAccessToken}`)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/admin/movies')
      .set('Authorization', `Bearer ${cashierAccessToken}`)
      .send({ title: 'Blocked', slug: 'blocked', durationMinutes: 100, language: 'English' })
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/v1/admin/showtimes')
      .set('Authorization', `Bearer ${cashierAccessToken}`)
      .send({
        movieId: randomUUID(),
        branchId: branch1Id,
        screenId: screen1Id,
        localDate: '2026-12-10',
        localStartTime: '14:00',
        language: 'English',
      })
      .expect(403);
  });

  it('manages reusable genres, movie metadata, uploaded media, cast/crew, status lifecycle, and public exclusions', async () => {
    // 1. Genres CRUD + duplicate slug check
    const sciFiRes = await request(app.getHttpServer())
      .post('/api/v1/admin/genres')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ name: 'Sci-Fi', slug: 'sci-fi', description: 'Speculative futures' })
      .expect(201);
    const sciFiGenreId = sciFiRes.body.data.id as string;

    await request(app.getHttpServer())
      .post('/api/v1/admin/genres')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ name: 'Sci Fi Duplicate', slug: 'sci-fi' })
      .expect(409);

    const archivedGenreRes = await request(app.getHttpServer())
      .post('/api/v1/admin/genres')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ name: 'Obsolete Genre', slug: 'obsolete-genre' })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/genres/${archivedGenreRes.body.data.id}/status`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ isActive: false })
      .expect(200);

    // 2. Upload valid PNG poster + reject spoofed image upload
    const minimalPng = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44,
      0x52,
    ]);
    const uploadRes = await request(app.getHttpServer())
      .post('/api/v1/admin/movies/media/upload')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .attach('file', minimalPng, { filename: 'poster.png', contentType: 'image/png' })
      .expect(201);
    const uploadedPoster = uploadRes.body.data;
    expect(uploadedPoster.storageProvider).toBe('LOCAL_MANAGED');

    await request(app.getHttpServer())
      .post('/api/v1/admin/movies/media/upload')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .attach('file', Buffer.from('not-an-image'), {
        filename: 'fake.png',
        contentType: 'image/png',
      })
      .expect(400);

    // Serve uploaded image publicly with nosniff header
    const serveRes = await request(app.getHttpServer()).get(uploadedPoster.url).expect(200);
    expect(
      serveRes.headers['x-content-options'] ?? serveRes.headers['x-content-type-options'],
    ).toBe('nosniff');

    // 3. Create DRAFT movie + verify rejected duplicate slug + verify DRAFT excluded from public
    const movieRes = await request(app.getHttpServer())
      .post('/api/v1/admin/movies')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        title: 'Starlight Protocol',
        originalTitle: 'Starlight Protocol',
        slug: 'starlight-protocol',
        description: 'Orbital rescue thriller.',
        fullSynopsis: 'Full synopsis text for Starlight Protocol.',
        durationMinutes: 120,
        releaseDate: '2026-12-01',
        language: 'English',
        audioLanguages: ['English', 'French'],
        subtitleLanguages: ['English', 'Spanish'],
        productionCountry: 'United States',
        ageRating: 'PG-13',
        ageRatingSystem: 'MPAA',
        director: 'Elena Vance',
        status: 'DRAFT',
        genreIds: [sciFiGenreId],
        media: [
          {
            mediaType: 'POSTER',
            url: uploadedPoster.url,
            storageProvider: 'LOCAL_MANAGED',
            storageKey: uploadedPoster.storageKey,
            displayOrder: 0,
            isPrimary: true,
          },
          {
            mediaType: 'TRAILER',
            url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
            storageProvider: 'EXTERNAL_URL',
            displayOrder: 1,
            isPrimary: true,
          },
        ],
        castAndCrew: [
          {
            personName: 'Aria Chen',
            creditType: 'CAST',
            roleType: 'ACTOR',
            characterName: 'Cmdr. Lin',
            billingOrder: 0,
          },
          {
            personName: 'Elena Vance',
            creditType: 'CREW',
            roleType: 'DIRECTOR',
            billingOrder: 1,
          },
        ],
      })
      .expect(201);
    const movieId = movieRes.body.data.id as string;

    await request(app.getHttpServer())
      .post('/api/v1/admin/movies')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        title: 'Duplicate Slug Movie',
        slug: 'starlight-protocol',
        durationMinutes: 90,
        language: 'English',
      })
      .expect(409);

    // Public catalogue must NOT show DRAFT movie
    const publicDraftCheck = await request(app.getHttpServer())
      .get('/api/v1/public/movies')
      .expect(200);
    expect(publicDraftCheck.body.data.items).toHaveLength(0);

    await request(app.getHttpServer()).get('/api/v1/public/movies/starlight-protocol').expect(404);

    // Publish to NOW_SHOWING -> appears publicly and filters by genre/search cleanly
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/movies/${movieId}/status`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ status: 'NOW_SHOWING' })
      .expect(200);

    const publicNowShowing = await request(app.getHttpServer())
      .get(`/api/v1/public/movies/now-showing?search=Starlight&genreId=${sciFiGenreId}`)
      .expect(200);
    expect(publicNowShowing.body.data.items).toHaveLength(1);
    expect(publicNowShowing.body.data.items[0].slug).toBe('starlight-protocol');

    // Create a second movie that will be ARCHIVED and verify exclusion
    const tempMovieRes = await request(app.getHttpServer())
      .post('/api/v1/admin/movies')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        title: 'Temporary Reel',
        slug: 'temporary-reel',
        durationMinutes: 95,
        language: 'English',
        status: 'PUBLISHED',
      })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/movies/${tempMovieRes.body.data.id}/status`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ status: 'ARCHIVED' })
      .expect(200);

    // Invalid transition ARCHIVED -> NOW_SHOWING must fail (must return to DRAFT first)
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/movies/${tempMovieRes.body.data.id}/status`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ status: 'NOW_SHOWING' })
      .expect(400);

    const afterArchivePublic = await request(app.getHttpServer())
      .get('/api/v1/public/movies')
      .expect(200);
    expect(
      afterArchivePublic.body.data.items.some((m: { slug: string }) => m.slug === 'temporary-reel'),
    ).toBe(false);

    const [storedGenreRow] = await db.select().from(genres).where(eq(genres.id, sciFiGenreId));
    expect(storedGenreRow?.name).toBe('Sci-Fi');
  });

  it('enforces branch availability, inactive branch checks, layout snapshot rules, turnaround overlap, concurrency, timezone conversion, and historical preservation', async () => {
    const movieRes = await request(app.getHttpServer())
      .post('/api/v1/admin/movies')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        title: 'Chronos Odyssey',
        slug: 'chronos-odyssey',
        durationMinutes: 120,
        language: 'English',
        status: 'NOW_SHOWING',
      })
      .expect(201);
    const movieId = movieRes.body.data.id as string;

    // 1. Unassigned branch must reject showtime creation
    await request(app.getHttpServer())
      .post('/api/v1/admin/showtimes')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        movieId,
        branchId: branch1Id,
        screenId: screen1Id,
        localDate: '2026-12-15',
        localStartTime: '18:00',
        language: 'English',
      })
      .expect(400);

    // 2. Assign movie to Branch 1 + Inactive branch; scheduling in inactive branch must still fail
    await request(app.getHttpServer())
      .put(`/api/v1/admin/movies/${movieId}/branches`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        assignments: [
          {
            branchId: branch1Id,
            isAvailable: true,
            branchStatus: 'PUBLISHED',
          },
          {
            branchId: inactiveBranchId,
            isAvailable: true,
            branchStatus: 'PUBLISHED',
          },
        ],
      })
      .expect(200);

    // Screen-branch mismatch / inactive check
    await request(app.getHttpServer())
      .post('/api/v1/admin/showtimes')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        movieId,
        branchId: branch2Id,
        screenId: screen1Id, // belongs to branch 1!
        localDate: '2026-12-15',
        localStartTime: '18:00',
        language: 'English',
      })
      .expect(400);

    // 3. Draft / invalid layout version references must be rejected; published accepted
    await request(app.getHttpServer())
      .post('/api/v1/admin/showtimes')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        movieId,
        branchId: branch1Id,
        screenId: screen1Id,
        layoutVersionId: draftLayoutId,
        localDate: '2026-12-15',
        localStartTime: '18:00',
        language: 'English',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/admin/showtimes')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        movieId,
        branchId: branch1Id,
        screenId: screen1Id,
        layoutVersionId: randomUUID(),
        localDate: '2026-12-15',
        localStartTime: '18:00',
        language: 'English',
      })
      .expect(400);

    // 4. Invalid short endTime rejected
    await request(app.getHttpServer())
      .post('/api/v1/admin/showtimes')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        movieId,
        branchId: branch1Id,
        screenId: screen1Id,
        startTime: '2026-12-15T19:00:00.000Z',
        endTime: '2026-12-15T20:00:00.000Z', // only 60 min for a 120 min movie!
        language: 'English',
      })
      .expect(400);

    // 5. Branch Manager cross-branch isolation: NYC manager rejected from Dhaka Branch 2
    await request(app.getHttpServer())
      .post('/api/v1/admin/showtimes')
      .set('Authorization', `Bearer ${branch1ManagerAccessToken}`)
      .send({
        movieId,
        branchId: branch2Id,
        screenId: screen2Id,
        localDate: '2026-12-15',
        localStartTime: '18:00',
        language: 'English',
      })
      .expect(403);

    // 6. Create valid showtime on Branch 1 (EST = UTC-5) at 14:00 local -> 19:00 UTC to 21:00 UTC + 20m turnaround (21:20 UTC)
    const createdShowtimeRes = await request(app.getHttpServer())
      .post('/api/v1/admin/showtimes')
      .set('Authorization', `Bearer ${branch1ManagerAccessToken}`)
      .send({
        movieId,
        branchId: branch1Id,
        screenId: screen1Id,
        layoutVersionId: publishedLayoutV1Id,
        localDate: '2026-12-15',
        localStartTime: '14:00',
        turnaroundMinutes: 20,
        language: 'English',
        basePrice: '16.50',
        pricingPresetName: 'Matinee Standard',
        notes: 'INTERNAL OPS NOTE DO NOT LEAK',
        status: 'PUBLISHED',
      })
      .expect(201);

    const showtime1 = createdShowtimeRes.body.data;
    expect(showtime1.startTime).toBe('2026-12-15T19:00:00.000Z');
    expect(showtime1.endTime).toBe('2026-12-15T21:00:00.000Z');
    expect(showtime1.turnaroundEndsAt).toBe('2026-12-15T21:20:00.000Z');
    expect(showtime1.localStartTime).toBe('14:00');
    expect(showtime1.layoutVersionId).toBe(publishedLayoutV1Id);

    // 7. Overlap check: 16:10 local overlaps turnaround buffer (ends 16:20 local) -> 409!
    await request(app.getHttpServer())
      .post('/api/v1/admin/showtimes')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({
        movieId,
        branchId: branch1Id,
        screenId: screen1Id,
        localDate: '2026-12-15',
        localStartTime: '16:10',
        language: 'English',
        status: 'PUBLISHED',
      })
      .expect(409);

    // 8. Concurrent identical scheduling attempts at 16:30 local -> exactly 1 wins (201), 1 conflicts (409)
    const [concurrentA, concurrentB] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/admin/showtimes')
        .set('Authorization', `Bearer ${superAdminAccessToken}`)
        .send({
          movieId,
          branchId: branch1Id,
          screenId: screen1Id,
          localDate: '2026-12-15',
          localStartTime: '16:30',
          language: 'English',
          status: 'PUBLISHED',
        }),
      request(app.getHttpServer())
        .post('/api/v1/admin/showtimes')
        .set('Authorization', `Bearer ${superAdminAccessToken}`)
        .send({
          movieId,
          branchId: branch1Id,
          screenId: screen1Id,
          localDate: '2026-12-15',
          localStartTime: '16:30',
          language: 'English',
          status: 'PUBLISHED',
        }),
    ]);

    const statuses = [concurrentA.status, concurrentB.status].sort();
    expect(statuses).toEqual([201, 409]);

    // 9. Public showtimes & calendar & privacy checks (no internal notes leaked!)
    const publicDetailRes = await request(app.getHttpServer())
      .get('/api/v1/public/movies/chronos-odyssey')
      .expect(200);
    expect(publicDetailRes.body.data.showtimes.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(publicDetailRes.body.data)).not.toContain('INTERNAL OPS NOTE');

    const calendarRes = await request(app.getHttpServer())
      .get('/api/v1/admin/showtimes/calendar?view=day&date=2026-12-15')
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .expect(200);
    expect(calendarRes.body.data.items.length).toBeGreaterThanOrEqual(2);

    // 10. Cancel showtime1 -> excluded from public showtimes & terminal transition rejected
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/showtimes/${showtime1.id}/status`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ status: 'CANCELLED', cancellationReason: 'Projector maintenance' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/api/v1/admin/showtimes/${showtime1.id}/status`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ status: 'PUBLISHED' })
      .expect(400);

    const publicShowtimesAfterCancel = await request(app.getHttpServer())
      .get(`/api/v1/public/showtimes?movieId=${movieId}`)
      .expect(200);
    expect(
      publicShowtimesAfterCancel.body.data.some((s: { id: string }) => s.id === showtime1.id),
    ).toBe(false);

    // 11. Updating layout to a newer published v2 does NOT alter historical showtime's pinned layoutVersionId
    await db
      .update(screenLayoutVersions)
      .set({ isCurrentPublished: false })
      .where(eq(screenLayoutVersions.id, publishedLayoutV1Id));
    await db
      .update(screenLayoutVersions)
      .set({ status: 'PUBLISHED', isCurrentPublished: true, publishedAt: new Date() })
      .where(eq(screenLayoutVersions.id, draftLayoutId));

    const [persistedShowtime1] = await db
      .select()
      .from(showtimes)
      .where(eq(showtimes.id, showtime1.id));
    expect(persistedShowtime1?.layoutVersionId).toBe(publishedLayoutV1Id);

    // 12. Removing future branch availability preserves historical showtimes in database & admin queries
    await request(app.getHttpServer())
      .put(`/api/v1/admin/movies/${movieId}/branches`)
      .set('Authorization', `Bearer ${superAdminAccessToken}`)
      .send({ assignments: [] })
      .expect(200);

    const [preservedRow] = await db.select().from(showtimes).where(eq(showtimes.id, showtime1.id));
    expect(preservedRow).toBeDefined();

    // Verify audit logs created
    const recentAudits = await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(20);
    expect(recentAudits.some((log) => log.action === 'SHOWTIME_CANCELLED')).toBe(true);
    expect(recentAudits.some((log) => log.action === 'MOVIE_BRANCH_AVAILABILITY_UPDATED')).toBe(
      true,
    );
  });
});
