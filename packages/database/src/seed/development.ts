import argon2 from 'argon2';
import { and, count, eq } from 'drizzle-orm';

import { closeDatabaseConnection, getDb, verifyDatabaseConnection } from '../client';
import { loadDatabaseEnv } from '../config';
import {
  branchEmployees,
  branches,
  branchSettings,
  cinemas,
  genres,
  movieBranches,
  movieCast,
  movieGenres,
  movieMedia,
  movies,
  permissions,
  posTerminals,
  rolePermissions,
  roles,
  screenLayoutVersions,
  screens,
  seatCategories,
  seatingSections,
  seatRows,
  seats,
  showtimes,
  showtimeSeats,
  ticketPricingRules,
  userCredentials,
  userProfiles,
  userRoles,
  users,
} from '../schema';

interface SectionSpec {
  name: string;
  sectionCode: string;
  sectionType: 'LEFT' | 'CENTER' | 'RIGHT' | 'BALCONY' | 'CUSTOM';
  displayOrder: number;
  rows: number;
  seatsPerRow: number;
  xOffset: number;
  yOffset: number;
  elevationBase: number;
  width: number;
  height: number;
}

async function hashDevelopmentPassword(plainPassword: string): Promise<string> {
  return argon2.hash(plainPassword, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

function resolveDevSeedPassword(): string {
  loadDatabaseEnv();

  if (process.env.NODE_ENV === 'production') {
    throw new Error('Development seed cannot run when NODE_ENV=production.');
  }

  const password = process.env.SEED_DEV_PASSWORD?.trim();
  if (!password || password.length < 8) {
    throw new Error(
      'SEED_DEV_PASSWORD must be set (minimum 8 characters) in .env before running development seed.',
    );
  }

  return password;
}

function generateRowLabel(index: number): string {
  let label = '';
  let n = index;
  while (n >= 0) {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

export async function runDevelopmentSeed(): Promise<void> {
  const devPassword = resolveDevSeedPassword();
  await verifyDatabaseConnection();
  const db = getDb();

  const passwordHash = await hashDevelopmentPassword(devPassword);

  await db.transaction(async (tx) => {
    // 1. Seed Roles
    const roleSpecs = [
      {
        code: 'SUPER_ADMIN',
        name: 'Super Admin',
        description: 'Global platform administrator with cross-branch control',
        isBranchScoped: false,
      },
      {
        code: 'BRANCH_MANAGER',
        name: 'Branch Manager',
        description: 'Manages screens, showtimes, staff, and reports within assigned branch',
        isBranchScoped: true,
      },
      {
        code: 'BRANCH_SUPERVISOR',
        name: 'Branch Supervisor',
        description: 'Supervises daily POS operations and reconciliations',
        isBranchScoped: true,
      },
      {
        code: 'CASHIER',
        name: 'Cashier',
        description: 'Operates branch POS counter sales and shift cash handling',
        isBranchScoped: true,
      },
      {
        code: 'TICKET_OPERATOR',
        name: 'Ticket Operator',
        description: 'Scans and validates customer entry tickets',
        isBranchScoped: true,
      },
      {
        code: 'CUSTOMER',
        name: 'Customer',
        description: 'Public ticket booking user',
        isBranchScoped: false,
      },
    ];

    await tx.insert(roles).values(roleSpecs).onConflictDoNothing({ target: roles.code });

    // 2. Seed Permissions
    const permissionCodes = [
      'branch.create',
      'branch.view',
      'branch.update',
      'branch.delete',
      'branch.manage',
      'employee.create',
      'employee.view',
      'employee.update',
      'employee.deactivate',
      'employee.assign_branch',
      'employee.assign_role',
      'cinema.create',
      'cinema.view',
      'cinema.update',
      'cinema.delete',
      'screen.manage',
      'seating.manage',
      'seating.view',
      'movie.create',
      'movie.view',
      'movie.update',
      'movie.delete',
      'showtime.create',
      'showtime.update',
      'showtime.manage',
      'booking.create',
      'booking.view',
      'booking.cancel',
      'booking.manage',
      'ticket.sell',
      'ticket.scan',
      'ticket.view',
      'ticket.void',
      'ticket.history.view',
      'payment.view',
      'payment.refund',
      'payment.manage',
      'report.view',
      'report.export',
      'analytics.view.global',
      'analytics.view.branch',
      'analytics.view.revenue',
      'analytics.view.payments',
      'analytics.view.refunds',
      'analytics.view.cashiers',
      'analytics.view.checkins',
      'reports.export.global',
      'reports.export.branch',
      'settings.view',
      'settings.manage',
      'pos.dashboard.view',
      'pos.sales.create',
      'pos.sales.view',
      'pos.sales.cancel',
      'pos.receipts.print',
      'pos.receipts.reprint',
      'pos.shifts.open',
      'pos.shifts.close',
      'pos.shifts.view',
      'pos.shifts.reconcile',
      'pos.shifts.approve',
      'pos.terminals.view',
      'pos.terminals.manage',
      'pos.reports.view',
      'pos.refunds.create',
      'pos.refunds.approve',
    ];

    await tx
      .insert(permissions)
      .values(
        permissionCodes.map((code) => {
          const [resource = 'system', ...rest] = code.split('.');
          const action = rest.join('.') || 'manage';
          return {
            code,
            resource,
            action,
            description: `Permission to ${action} ${resource}`,
          };
        }),
      )
      .onConflictDoNothing({ target: permissions.code });

    const allRoles = await tx.select().from(roles);
    const allPermissions = await tx.select().from(permissions);
    const roleMap = new Map(allRoles.map((r) => [r.code, r.id]));
    const permMap = new Map(allPermissions.map((p) => [p.code, p.id]));

    const rolePermGrants: Record<string, string[]> = {
      SUPER_ADMIN: permissionCodes,
      BRANCH_MANAGER: [
        'branch.view',
        'branch.update',
        'employee.create',
        'employee.view',
        'employee.update',
        'employee.deactivate',
        'employee.assign_branch',
        'employee.assign_role',
        'cinema.create',
        'cinema.view',
        'cinema.update',
        'screen.manage',
        'seating.manage',
        'seating.view',
        'movie.view',
        'showtime.create',
        'showtime.update',
        'showtime.manage',
        'booking.create',
        'booking.view',
        'booking.cancel',
        'booking.manage',
        'ticket.sell',
        'ticket.scan',
        'ticket.view',
        'ticket.void',
        'ticket.history.view',
        'payment.view',
        'payment.refund',
        'report.view',
        'report.export',
        'analytics.view.branch',
        'analytics.view.revenue',
        'analytics.view.payments',
        'analytics.view.refunds',
        'analytics.view.cashiers',
        'analytics.view.checkins',
        'reports.export.branch',
        'settings.view',
        'pos.dashboard.view',
        'pos.sales.create',
        'pos.sales.view',
        'pos.sales.cancel',
        'pos.receipts.print',
        'pos.receipts.reprint',
        'pos.shifts.open',
        'pos.shifts.close',
        'pos.shifts.view',
        'pos.shifts.reconcile',
        'pos.shifts.approve',
        'pos.terminals.view',
        'pos.terminals.manage',
        'pos.reports.view',
        'pos.refunds.create',
        'pos.refunds.approve',
      ],
      BRANCH_SUPERVISOR: [
        'branch.view',
        'employee.view',
        'cinema.view',
        'seating.view',
        'movie.view',
        'booking.create',
        'booking.view',
        'booking.cancel',
        'ticket.sell',
        'ticket.scan',
        'ticket.view',
        'ticket.void',
        'ticket.history.view',
        'payment.view',
        'payment.refund',
        'report.view',
        'analytics.view.branch',
        'analytics.view.revenue',
        'analytics.view.cashiers',
        'analytics.view.checkins',
        'pos.dashboard.view',
        'pos.sales.create',
        'pos.sales.view',
        'pos.sales.cancel',
        'pos.receipts.print',
        'pos.receipts.reprint',
        'pos.shifts.open',
        'pos.shifts.close',
        'pos.shifts.view',
        'pos.shifts.reconcile',
        'pos.shifts.approve',
        'pos.terminals.view',
        'pos.reports.view',
        'pos.refunds.create',
        'pos.refunds.approve',
      ],
      CASHIER: [
        'branch.view',
        'cinema.view',
        'seating.view',
        'movie.view',
        'booking.create',
        'booking.view',
        'ticket.sell',
        'ticket.view',
        'ticket.scan',
        'ticket.history.view',
        'payment.view',
        'pos.dashboard.view',
        'pos.sales.create',
        'pos.sales.view',
        'pos.sales.cancel',
        'pos.receipts.print',
        'pos.shifts.open',
        'pos.shifts.close',
        'pos.shifts.view',
        'pos.terminals.view',
      ],
      TICKET_OPERATOR: [
        'branch.view',
        'cinema.view',
        'seating.view',
        'movie.view',
        'booking.view',
        'ticket.sell',
        'ticket.scan',
        'ticket.view',
        'ticket.history.view',
        'pos.dashboard.view',
        'pos.sales.create',
        'pos.sales.view',
        'pos.receipts.print',
        'pos.shifts.open',
        'pos.shifts.close',
        'pos.shifts.view',
        'pos.terminals.view',
      ],
      CUSTOMER: [
        'branch.view',
        'movie.view',
        'seating.view',
        'booking.create',
        'booking.view',
        'booking.cancel',
        'ticket.view',
      ],
    };

    const rpRows: Array<{ roleId: string; permissionId: string }> = [];
    for (const [roleCode, codes] of Object.entries(rolePermGrants)) {
      const roleId = roleMap.get(roleCode);
      if (!roleId) continue;
      for (const permCode of codes) {
        const permissionId = permMap.get(permCode);
        if (permissionId) {
          rpRows.push({ roleId, permissionId });
        }
      }
    }

    if (rpRows.length > 0) {
      await tx
        .insert(rolePermissions)
        .values(rpRows)
        .onConflictDoNothing({ target: [rolePermissions.roleId, rolePermissions.permissionId] });
    }

    // 3. Seed Seat Categories
    await tx
      .insert(seatCategories)
      .values([
        {
          code: 'STANDARD',
          name: 'Standard',
          categoryType: 'STANDARD',
          description: 'Standard auditorium seating',
          colorHex: '#64748b',
          basePriceMultiplier: '1.00',
          isAccessibleDefault: false,
          displayOrder: 0,
        },
        {
          code: 'PREMIUM',
          name: 'Premium',
          categoryType: 'PREMIUM',
          description: 'Enhanced sightline seating',
          colorHex: '#2563eb',
          basePriceMultiplier: '1.35',
          isAccessibleDefault: false,
          displayOrder: 1,
        },
        {
          code: 'VIP',
          name: 'VIP Recliner',
          categoryType: 'VIP',
          description: 'Luxury recliner seating',
          colorHex: '#d97706',
          basePriceMultiplier: '1.80',
          isAccessibleDefault: false,
          displayOrder: 2,
        },
        {
          code: 'COUPLE',
          name: 'Couple Twin',
          categoryType: 'CUSTOM',
          description: 'Double lounge seating',
          colorHex: '#e11d48',
          basePriceMultiplier: '2.00',
          isAccessibleDefault: false,
          displayOrder: 3,
        },
        {
          code: 'ACCESSIBLE',
          name: 'Accessible',
          categoryType: 'ACCESSIBLE',
          description: 'Wheelchair-accessible companion seating',
          colorHex: '#10b981',
          basePriceMultiplier: '1.00',
          isAccessibleDefault: true,
          displayOrder: 4,
        },
      ])
      .onConflictDoNothing({ target: seatCategories.code });

    const categoryList = await tx.select().from(seatCategories);
    const categoryMap = new Map(categoryList.map((c) => [c.code, c.id]));
    const standardCatId = categoryMap.get('STANDARD')!;
    const premiumCatId = categoryMap.get('PREMIUM')!;
    const vipCatId = categoryMap.get('VIP')!;

    // 4. Seed Branches
    const branchSpecs = [
      {
        name: 'Scenovix Branch 01',
        code: 'BR-01',
        slug: 'scenovix-branch-01',
        description: 'Flagship multi-screen cinema complex',
        address: '100 Cinema Plaza',
        city: 'New York',
        country: 'US',
        postalCode: '10001',
        phone: '+1-555-0101',
        email: 'branch01@scenovix.local',
        latitude: '40.750500',
        longitude: '-73.993400',
        openingTime: '09:00:00',
        closingTime: '23:59:00',
        timezone: 'America/New_York',
        currency: 'USD',
        status: 'ACTIVE' as const,
      },
      {
        name: 'Scenovix Branch 02',
        code: 'BR-02',
        slug: 'scenovix-branch-02',
        description: 'West End boutique multiplex cinema',
        address: '220 Projector Street',
        city: 'London',
        country: 'GB',
        postalCode: 'SW1A 1AA',
        phone: '+44-20-7946-0202',
        email: 'branch02@scenovix.local',
        latitude: '51.509865',
        longitude: '-0.118092',
        openingTime: '10:00:00',
        closingTime: '23:45:00',
        timezone: 'Europe/London',
        currency: 'GBP',
        status: 'ACTIVE' as const,
      },
    ];

    await tx.insert(branches).values(branchSpecs).onConflictDoNothing({ target: branches.code });

    const branchRows = await tx.select().from(branches);
    const branchMap = new Map(branchRows.map((b) => [b.code, b]));
    const branch01 = branchMap.get('BR-01')!;
    const branch02 = branchMap.get('BR-02')!;

    await tx
      .insert(branchSettings)
      .values([
        {
          branchId: branch01.id,
          defaultHoldDurationSeconds: 600,
          maxSeatsPerBooking: 10,
          taxRatePercent: '8.87',
          serviceFeeAmount: '1.50',
        },
        {
          branchId: branch02.id,
          defaultHoldDurationSeconds: 600,
          maxSeatsPerBooking: 8,
          taxRatePercent: '20.00',
          serviceFeeAmount: '1.25',
        },
      ])
      .onConflictDoNothing({ target: branchSettings.branchId });

    await tx
      .insert(posTerminals)
      .values([
        {
          branchId: branch01.id,
          terminalCode: 'POS-01-A',
          name: 'Branch 01 Counter A',
          printerConfig: { paperWidth: '80mm', footerNote: 'Thank you for visiting Scenovix.' },
        },
        {
          branchId: branch01.id,
          terminalCode: 'POS-01-B',
          name: 'Branch 01 Counter B',
          printerConfig: { paperWidth: '80mm', footerNote: 'Thank you for visiting Scenovix.' },
        },
        {
          branchId: branch02.id,
          terminalCode: 'POS-02-A',
          name: 'Branch 02 Counter A',
          printerConfig: { paperWidth: '80mm', footerNote: 'Thank you for visiting Scenovix.' },
        },
        {
          branchId: branch02.id,
          terminalCode: 'POS-02-B',
          name: 'Branch 02 Counter B',
          printerConfig: { paperWidth: '80mm', footerNote: 'Thank you for visiting Scenovix.' },
        },
      ])
      .onConflictDoNothing({ target: [posTerminals.branchId, posTerminals.terminalCode] });

    // 5. Seed Development Users (Super Admin, Branch Managers, Cashiers)
    async function ensureUser(input: {
      email: string;
      firstName: string;
      lastName: string;
      roleCode: string;
      branchId?: string;
      employeeCode?: string;
      jobTitle?: string;
    }): Promise<string> {
      const existing = await tx
        .select()
        .from(users)
        .where(eq(users.email, input.email.toLowerCase()))
        .limit(1);

      let userId: string;
      if (existing[0]) {
        userId = existing[0].id;
      } else {
        const [created] = await tx
          .insert(users)
          .values({
            email: input.email.toLowerCase(),
            status: 'ACTIVE',
            emailVerifiedAt: new Date(),
          })
          .returning({ id: users.id });
        userId = created!.id;

        await tx
          .insert(userProfiles)
          .values({
            userId,
            firstName: input.firstName,
            lastName: input.lastName,
            displayName: `${input.firstName} ${input.lastName}`,
          })
          .onConflictDoNothing({ target: userProfiles.userId });

        await tx
          .insert(userCredentials)
          .values({
            userId,
            passwordHash,
            passwordAlgorithm: 'argon2id',
          })
          .onConflictDoNothing({ target: userCredentials.userId });
      }

      const roleId = roleMap.get(input.roleCode);
      if (roleId) {
        await tx
          .insert(userRoles)
          .values({
            userId,
            roleId,
            branchId: input.branchId ?? null,
          })
          .onConflictDoNothing();
      }

      if (input.branchId && input.employeeCode) {
        await tx
          .insert(branchEmployees)
          .values({
            userId,
            branchId: input.branchId,
            employeeCode: input.employeeCode,
            jobTitle: input.jobTitle ?? input.roleCode,
            employeeStatus: 'ACTIVE',
          })
          .onConflictDoNothing({ target: [branchEmployees.userId, branchEmployees.branchId] });
      }

      return userId;
    }

    const superAdminId = await ensureUser({
      email: 'superadmin@scenovix.local',
      firstName: 'Platform',
      lastName: 'Administrator',
      roleCode: 'SUPER_ADMIN',
    });

    await ensureUser({
      email: 'manager.br01@scenovix.local',
      firstName: 'Alex',
      lastName: 'Mercer',
      roleCode: 'BRANCH_MANAGER',
      branchId: branch01.id,
      employeeCode: 'EMP-01-001',
      jobTitle: 'Branch Manager',
    });

    await ensureUser({
      email: 'cashier.br01@scenovix.local',
      firstName: 'Jordan',
      lastName: 'Lee',
      roleCode: 'CASHIER',
      branchId: branch01.id,
      employeeCode: 'EMP-01-002',
      jobTitle: 'POS Cashier',
    });

    await ensureUser({
      email: 'manager.br02@scenovix.local',
      firstName: 'Clara',
      lastName: 'Bennett',
      roleCode: 'BRANCH_MANAGER',
      branchId: branch02.id,
      employeeCode: 'EMP-02-001',
      jobTitle: 'Branch Manager',
    });

    await ensureUser({
      email: 'cashier.br02@scenovix.local',
      firstName: 'Oliver',
      lastName: 'Hayes',
      roleCode: 'CASHIER',
      branchId: branch02.id,
      employeeCode: 'EMP-02-002',
      jobTitle: 'POS Cashier',
    });

    // 6. Seed Genres & Movies
    await tx
      .insert(genres)
      .values([
        { name: 'Sci-Fi', slug: 'sci-fi', description: 'Science fiction and speculative cinema' },
        { name: 'Action', slug: 'action', description: 'High-tempo action and stunt features' },
        { name: 'Drama', slug: 'drama', description: 'Character-driven dramatic cinema' },
        { name: 'Thriller', slug: 'thriller', description: 'Suspense and mystery features' },
      ])
      .onConflictDoNothing({ target: genres.slug });

    const genreRows = await tx.select().from(genres);
    const genreMap = new Map(genreRows.map((g) => [g.slug, g.id]));

    await tx
      .insert(movies)
      .values([
        {
          title: 'Orbital Horizon',
          originalTitle: 'Orbital Horizon',
          slug: 'orbital-horizon',
          description: 'An interstellar navigation crew races to stabilize a collapsing gateway.',
          fullSynopsis:
            'When an outer-rim wormhole destabilizes, Commander Lin and the Orbital Horizon crew embark on a high-stakes mission to restore the transit corridor before deep-space colonies lose contact.',
          durationMinutes: 142,
          releaseDate: '2026-11-01',
          language: 'English',
          supportedLanguages: ['English', 'Spanish', 'French'],
          subtitleLanguages: ['English', 'Spanish', 'Arabic'],
          productionCountry: 'United States',
          ageRating: 'PG-13',
          ageRatingSystem: 'MPAA',
          director: 'Elena Vance',
          status: 'NOW_SHOWING',
          publishedAt: new Date(),
        },
        {
          title: 'The Midnight Projectionist',
          originalTitle: 'The Midnight Projectionist',
          slug: 'the-midnight-projectionist',
          description: 'A restored reel uncovers a forgotten cinematic mystery.',
          fullSynopsis:
            'In a historic West End picture palace, archivist Arthur Vance discovers an uncredited 1960s 70mm reel whose missing frames reveal an unsolved disappearance.',
          durationMinutes: 118,
          releaseDate: '2026-11-15',
          language: 'English',
          supportedLanguages: ['English'],
          subtitleLanguages: ['English', 'French'],
          productionCountry: 'United Kingdom',
          ageRating: 'PG',
          ageRatingSystem: 'BBFC',
          director: 'Marcus Sterling',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      ])
      .onConflictDoNothing({ target: movies.slug });

    const movieRows = await tx.select().from(movies);
    const movieMap = new Map(movieRows.map((m) => [m.slug, m]));
    const movie1 = movieMap.get('orbital-horizon')!;
    const movie2 = movieMap.get('the-midnight-projectionist')!;

    for (const m of [movie1, movie2]) {
      const existingMedia = await tx
        .select({ total: count() })
        .from(movieMedia)
        .where(eq(movieMedia.movieId, m.id));
      if ((existingMedia[0]?.total ?? 0) === 0) {
        await tx.insert(movieMedia).values({
          movieId: m.id,
          mediaType: 'POSTER',
          url: `https://cdn.scenovix.local/posters/${m.slug}.jpg`,
          altText: `${m.title} official poster`,
          displayOrder: 0,
          isPrimary: true,
        });
      }

      const existingCast = await tx
        .select({ total: count() })
        .from(movieCast)
        .where(eq(movieCast.movieId, m.id));
      if ((existingCast[0]?.total ?? 0) === 0) {
        await tx.insert(movieCast).values({
          movieId: m.id,
          personName: m.slug === 'orbital-horizon' ? 'Aria Chen' : 'Julian Cross',
          characterName: m.slug === 'orbital-horizon' ? 'Commander Lin' : 'Arthur Vance',
          roleType: 'ACTOR',
          billingOrder: 0,
        });
      }
    }

    await tx
      .insert(movieGenres)
      .values([
        { movieId: movie1.id, genreId: genreMap.get('sci-fi')! },
        { movieId: movie1.id, genreId: genreMap.get('action')! },
        { movieId: movie2.id, genreId: genreMap.get('drama')! },
        { movieId: movie2.id, genreId: genreMap.get('thriller')! },
      ])
      .onConflictDoNothing({ target: [movieGenres.movieId, movieGenres.genreId] });

    await tx
      .insert(movieBranches)
      .values([
        { movieId: movie1.id, branchId: branch01.id, isAvailable: true },
        { movieId: movie1.id, branchId: branch02.id, isAvailable: true },
        { movieId: movie2.id, branchId: branch01.id, isAvailable: true },
        { movieId: movie2.id, branchId: branch02.id, isAvailable: true },
      ])
      .onConflictDoNothing({ target: [movieBranches.movieId, movieBranches.branchId] });

    // 7. Seed Cinemas, Screens, Dynamic Layouts, and Computed Capacities
    async function ensureCinemaAndScreen(params: {
      branchId: string;
      cinemaName: string;
      cinemaCode: string;
      screenName: string;
      screenNumber: number;
      screenType: 'IMAX' | 'DOLBY_ATMOS' | 'STANDARD_2D';
      screenWidth: string;
      screenHeight: string;
      sectionsSpec: SectionSpec[];
    }): Promise<{ screenId: string; layoutVersionId: string }> {
      await tx
        .insert(cinemas)
        .values({
          branchId: params.branchId,
          name: params.cinemaName,
          code: params.cinemaCode,
          status: 'ACTIVE',
        })
        .onConflictDoNothing({ target: [cinemas.branchId, cinemas.code] });

      const [cinema] = await tx
        .select()
        .from(cinemas)
        .where(and(eq(cinemas.branchId, params.branchId), eq(cinemas.code, params.cinemaCode)))
        .limit(1);

      await tx
        .insert(screens)
        .values({
          branchId: params.branchId,
          cinemaId: cinema!.id,
          name: params.screenName,
          code: `SCR-${String(params.screenNumber).padStart(2, '0')}`,
          screenNumber: params.screenNumber,
          screenType: params.screenType,
          screenWidth: params.screenWidth,
          screenHeight: params.screenHeight,
          screenPositionConfig: {
            centerX: 50,
            centerY: 0,
            centerZ: 3.5,
            tiltDegrees: 4,
          },
          defaultTurnaroundMinutes: 25,
          status: 'ACTIVE',
        })
        .onConflictDoNothing({ target: [screens.cinemaId, screens.screenNumber] });

      const [screen] = await tx
        .select()
        .from(screens)
        .where(and(eq(screens.cinemaId, cinema!.id), eq(screens.screenNumber, params.screenNumber)))
        .limit(1);

      await tx
        .insert(screenLayoutVersions)
        .values({
          screenId: screen!.id,
          versionNumber: 1,
          name: `${params.screenName} Layout v1`,
          status: 'PUBLISHED',
          isCurrentPublished: true,
          totalCapacity: 0,
          coordinateUnit: 'NORMALIZED',
          stageWidth: '100.000',
          stageDepth: '100.000',
          layoutConfig: {
            coordinateSystem: 'NORMALIZED_TOP_LEFT',
            viewerEyeHeight: 1.15,
            rowTierRise: 0.35,
            screenElevationZ: 2.0,
          },
          createdBy: superAdminId,
          publishedBy: superAdminId,
          publishedAt: new Date(),
        })
        .onConflictDoNothing({
          target: [screenLayoutVersions.screenId, screenLayoutVersions.versionNumber],
        });

      const [layoutVersion] = await tx
        .select()
        .from(screenLayoutVersions)
        .where(
          and(
            eq(screenLayoutVersions.screenId, screen!.id),
            eq(screenLayoutVersions.versionNumber, 1),
          ),
        )
        .limit(1);

      const existingSections = await tx
        .select({ total: count() })
        .from(seatingSections)
        .where(eq(seatingSections.layoutVersionId, layoutVersion!.id));

      if ((existingSections[0]?.total ?? 0) === 0) {
        const seatRecords: Array<typeof seats.$inferInsert> = [];

        for (const secSpec of params.sectionsSpec) {
          const [section] = await tx
            .insert(seatingSections)
            .values({
              layoutVersionId: layoutVersion!.id,
              name: secSpec.name,
              sectionCode: secSpec.sectionCode,
              sectionType: secSpec.sectionType,
              displayOrder: secSpec.displayOrder,
              xPosition: secSpec.xOffset.toFixed(4),
              yPosition: secSpec.yOffset.toFixed(4),
              width: secSpec.width.toFixed(4),
              height: secSpec.height.toFixed(4),
              aisleConfiguration: { walkwayLeftWidth: 2, walkwayRightWidth: 2 },
            })
            .returning();

          for (let r = 0; r < secSpec.rows; r += 1) {
            const rowLabel = generateRowLabel(r);
            const rowY = secSpec.yOffset + r * 5.0;
            const rowZ = secSpec.elevationBase + r * 0.35;

            const [row] = await tx
              .insert(seatRows)
              .values({
                layoutVersionId: layoutVersion!.id,
                sectionId: section!.id,
                rowLabel,
                rowOrder: r,
                xPosition: secSpec.xOffset.toFixed(4),
                yPosition: rowY.toFixed(4),
                elevationZ: rowZ.toFixed(4),
                seatSpacing: '2.2000',
                rowCurve: secSpec.sectionType === 'CENTER' ? '0.0500' : '0.0000',
              })
              .returning();

            const categoryId =
              secSpec.sectionType === 'BALCONY'
                ? vipCatId
                : r >= secSpec.rows - 3
                  ? premiumCatId
                  : standardCatId;

            for (let s = 1; s <= secSpec.seatsPerRow; s += 1) {
              const seatX = secSpec.xOffset + (s - 1) * 2.2;
              seatRecords.push({
                layoutVersionId: layoutVersion!.id,
                sectionId: section!.id,
                rowId: row!.id,
                seatNumber: s,
                seatLabel: `${secSpec.sectionCode}-${rowLabel}${s}`,
                categoryId,
                xPosition: seatX.toFixed(4),
                yPosition: rowY.toFixed(4),
                zPosition: rowZ.toFixed(4),
                rotation:
                  secSpec.sectionType === 'LEFT'
                    ? '6.000'
                    : secSpec.sectionType === 'RIGHT'
                      ? '-6.000'
                      : '0.000',
                isAccessible: r === 0 && s === 1,
                status: 'ACTIVE',
              });
            }
          }
        }

        if (seatRecords.length > 0) {
          await tx.insert(seats).values(seatRecords);
        }
      }

      // Compute capacity dynamically from persisted active physical seats
      const [computed] = await tx
        .select({ total: count() })
        .from(seats)
        .where(and(eq(seats.layoutVersionId, layoutVersion!.id), eq(seats.status, 'ACTIVE')));

      await tx
        .update(screenLayoutVersions)
        .set({ totalCapacity: computed?.total ?? 0 })
        .where(eq(screenLayoutVersions.id, layoutVersion!.id));

      return { screenId: screen!.id, layoutVersionId: layoutVersion!.id };
    }

    // Branch 01: Left 10x8 (80), Center 12x14 (168), Right 10x8 (80) -> computed 328
    const b1Screen1 = await ensureCinemaAndScreen({
      branchId: branch01.id,
      cinemaName: 'Scenovix Multiplex 01',
      cinemaCode: 'CIN-01',
      screenName: 'Grand IMAX Hall',
      screenNumber: 1,
      screenType: 'IMAX',
      screenWidth: '22.000',
      screenHeight: '12.500',
      sectionsSpec: [
        {
          name: 'Left Wing',
          sectionCode: 'L',
          sectionType: 'LEFT',
          displayOrder: 0,
          rows: 10,
          seatsPerRow: 8,
          xOffset: 4,
          yOffset: 14,
          elevationBase: 0,
          width: 22,
          height: 55,
        },
        {
          name: 'Center Orchestra',
          sectionCode: 'C',
          sectionType: 'CENTER',
          displayOrder: 1,
          rows: 12,
          seatsPerRow: 14,
          xOffset: 30,
          yOffset: 12,
          elevationBase: 0,
          width: 36,
          height: 65,
        },
        {
          name: 'Right Wing',
          sectionCode: 'R',
          sectionType: 'RIGHT',
          displayOrder: 2,
          rows: 10,
          seatsPerRow: 8,
          xOffset: 72,
          yOffset: 14,
          elevationBase: 0,
          width: 22,
          height: 55,
        },
      ],
    });

    // Branch 02: Left 6x6 (36), Center 8x10 (80), Right 6x6 (36), Balcony 4x12 (48) -> computed 200
    const b2Screen1 = await ensureCinemaAndScreen({
      branchId: branch02.id,
      cinemaName: 'Scenovix West End',
      cinemaCode: 'CIN-02',
      screenName: 'Dolby Boutique Screen',
      screenNumber: 1,
      screenType: 'DOLBY_ATMOS',
      screenWidth: '16.500',
      screenHeight: '9.200',
      sectionsSpec: [
        {
          name: 'Left Tier',
          sectionCode: 'L',
          sectionType: 'LEFT',
          displayOrder: 0,
          rows: 6,
          seatsPerRow: 6,
          xOffset: 6,
          yOffset: 14,
          elevationBase: 0,
          width: 18,
          height: 36,
        },
        {
          name: 'Center Stalls',
          sectionCode: 'C',
          sectionType: 'CENTER',
          displayOrder: 1,
          rows: 8,
          seatsPerRow: 10,
          xOffset: 32,
          yOffset: 12,
          elevationBase: 0,
          width: 30,
          height: 46,
        },
        {
          name: 'Right Tier',
          sectionCode: 'R',
          sectionType: 'RIGHT',
          displayOrder: 2,
          rows: 6,
          seatsPerRow: 6,
          xOffset: 70,
          yOffset: 14,
          elevationBase: 0,
          width: 18,
          height: 36,
        },
        {
          name: 'Upper Balcony',
          sectionCode: 'B',
          sectionType: 'BALCONY',
          displayOrder: 3,
          rows: 4,
          seatsPerRow: 12,
          xOffset: 28,
          yOffset: 64,
          elevationBase: 4.5,
          width: 40,
          height: 24,
        },
      ],
    });

    // 8. Seed Ticket Pricing Rules
    const existingPricing = await tx.select({ total: count() }).from(ticketPricingRules);
    if ((existingPricing[0]?.total ?? 0) === 0) {
      await tx.insert(ticketPricingRules).values([
        {
          name: 'Branch 01 Standard Base',
          branchId: branch01.id,
          seatCategoryId: standardCatId,
          basePrice: '14.00',
          currency: branch01.currency,
          priority: 10,
        },
        {
          name: 'Branch 01 Premium Base',
          branchId: branch01.id,
          seatCategoryId: premiumCatId,
          basePrice: '18.50',
          currency: branch01.currency,
          priority: 10,
        },
        {
          name: 'Branch 02 Standard Base',
          branchId: branch02.id,
          seatCategoryId: standardCatId,
          basePrice: '12.00',
          currency: branch02.currency,
          priority: 10,
        },
        {
          name: 'Branch 02 VIP Balcony Base',
          branchId: branch02.id,
          seatCategoryId: vipCatId,
          basePrice: '22.00',
          currency: branch02.currency,
          priority: 10,
        },
      ]);
    }

    // 9. Seed Example Showtimes & Initial Showtime Seat Inventory (only if no showtimes exist yet)
    const existingShowtimes = await tx.select({ total: count() }).from(showtimes);
    if ((existingShowtimes[0]?.total ?? 0) === 0) {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      tomorrow.setUTCHours(14, 0, 0, 0);

      const st1Start = new Date(tomorrow);
      const st1End = new Date(st1Start.getTime() + movie1.durationMinutes * 60_000);
      const st1Turnaround = new Date(st1End.getTime() + 25 * 60_000);

      const st2Start = new Date(tomorrow.getTime() + 1 * 60 * 60_000);
      const st2End = new Date(st2Start.getTime() + movie2.durationMinutes * 60_000);
      const st2Turnaround = new Date(st2End.getTime() + 25 * 60_000);

      const insertedShowtimes = await tx
        .insert(showtimes)
        .values([
          {
            movieId: movie1.id,
            branchId: branch01.id,
            screenId: b1Screen1.screenId,
            layoutVersionId: b1Screen1.layoutVersionId,
            startTime: st1Start,
            endTime: st1End,
            turnaroundEndsAt: st1Turnaround,
            turnaroundMinutes: 25,
            language: 'English',
            basePrice: '14.00',
            pricingCurrency: branch01.currency,
            pricingPresetName: 'Standard Evening Tier',
            status: 'PUBLISHED',
            publishedAt: new Date(),
          },
          {
            movieId: movie2.id,
            branchId: branch02.id,
            screenId: b2Screen1.screenId,
            layoutVersionId: b2Screen1.layoutVersionId,
            startTime: st2Start,
            endTime: st2End,
            turnaroundEndsAt: st2Turnaround,
            turnaroundMinutes: 25,
            language: 'English',
            basePrice: '12.00',
            pricingCurrency: branch02.currency,
            pricingPresetName: 'Boutique Screening Tier',
            status: 'PUBLISHED',
            publishedAt: new Date(),
          },
        ])
        .returning();

      for (const st of insertedShowtimes) {
        const layoutSeats = await tx
          .select()
          .from(seats)
          .where(and(eq(seats.layoutVersionId, st.layoutVersionId), eq(seats.status, 'ACTIVE')));

        const currency = st.branchId === branch01.id ? branch01.currency : branch02.currency;

        if (layoutSeats.length > 0) {
          await tx.insert(showtimeSeats).values(
            layoutSeats.map((seat) => ({
              showtimeId: st.id,
              layoutVersionId: st.layoutVersionId,
              seatId: seat.id,
              sectionId: seat.sectionId,
              rowId: seat.rowId,
              categoryId: seat.categoryId,
              seatLabelSnapshot: seat.seatLabel,
              seatNumberSnapshot: seat.seatNumber,
              xPositionSnapshot: seat.xPosition,
              yPositionSnapshot: seat.yPosition,
              isAccessibleSnapshot: seat.isAccessible,
              status: 'AVAILABLE' as const,
              price: seat.categoryId === vipCatId ? '22.00' : '14.00',
              currency,
            })),
          );
        }
      }
    }
  });
}

const isDirectExecution =
  process.argv[1]?.endsWith('development.ts') || process.argv[1]?.endsWith('development.js');

if (isDirectExecution) {
  runDevelopmentSeed()
    .then(() => {
      process.stdout.write('Development seed completed successfully.\n');
    })
    .catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Unknown seed error';
      process.stderr.write(`Development seed failed: ${message}\n`);
      process.exitCode = 1;
    })
    .finally(async () => {
      await closeDatabaseConnection();
    });
}
