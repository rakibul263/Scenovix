import assert from 'node:assert/strict';
import { after, describe, it } from 'node:test';

import { and, count, eq } from 'drizzle-orm';

import { closeDatabaseConnection, getDb, verifyDatabaseConnection } from '../src/client';
import {
  bookings,
  bookingSeats,
  branches,
  cinemas,
  movies,
  payments,
  screenLayoutVersions,
  screens,
  seatingSections,
  seatRows,
  seats,
  showtimes,
  showtimeSeats,
  tickets,
  users,
} from '../src/schema';
import { runDevelopmentSeed } from '../src/seed/development';

class RollbackSentinel extends Error {
  constructor() {
    super('ROLLBACK_TEST_TRANSACTION');
  }
}

async function withRollbackTransaction<T>(
  fn: (tx: Parameters<Parameters<ReturnType<typeof getDb>['transaction']>[0]>[0]) => Promise<T>,
): Promise<T> {
  const db = getDb();
  let result!: T;

  try {
    await db.transaction(async (tx) => {
      result = await fn(tx);
      throw new RollbackSentinel();
    });
  } catch (error) {
    if (!(error instanceof RollbackSentinel)) {
      throw error;
    }
  }

  return result;
}

describe('Scenovix Neon PostgreSQL & Drizzle Schema Validation', () => {
  after(async () => {
    await closeDatabaseConnection();
  });

  it('1. connects to Neon PostgreSQL successfully', async () => {
    const ok = await verifyDatabaseConnection();
    assert.equal(ok, true);
  });

  it('2. seed script is idempotent across repeated executions', async () => {
    const db = getDb();
    await runDevelopmentSeed();
    const [branchesBefore] = await db.select({ total: count() }).from(branches);
    const [seatsBefore] = await db.select({ total: count() }).from(seats);

    await runDevelopmentSeed();
    const [branchesAfter] = await db.select({ total: count() }).from(branches);
    const [seatsAfter] = await db.select({ total: count() }).from(seats);

    assert.equal(branchesBefore?.total, 2);
    assert.equal(branchesAfter?.total, branchesBefore?.total);
    assert.equal(seatsAfter?.total, seatsBefore?.total);
    assert.equal(seatsAfter?.total, 328 + 200);
  });

  it('3. enforces branch code & slug uniqueness', async () => {
    await withRollbackTransaction(async (tx) => {
      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(branches).values({
            name: 'Duplicate Code Branch',
            code: 'BR-01',
            slug: 'unique-slug-test',
            address: '1 Test St',
            city: 'Austin',
            country: 'US',
            openingTime: '09:00:00',
            closingTime: '23:00:00',
            timezone: 'America/Chicago',
            currency: 'USD',
          });
        });
      });

      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(branches).values({
            name: 'Duplicate Slug Branch',
            code: 'BR-99',
            slug: 'scenovix-branch-01',
            address: '1 Test St',
            city: 'Austin',
            country: 'US',
            openingTime: '09:00:00',
            closingTime: '23:00:00',
            timezone: 'America/Chicago',
            currency: 'USD',
          });
        });
      });
    });
  });

  it('4. enforces screen uniqueness within cinema and branch-to-screen consistency', async () => {
    await withRollbackTransaction(async (tx) => {
      const [br1] = await tx.select().from(branches).where(eq(branches.code, 'BR-01')).limit(1);
      const [br2] = await tx.select().from(branches).where(eq(branches.code, 'BR-02')).limit(1);
      const [cin1] = await tx.select().from(cinemas).where(eq(cinemas.branchId, br1!.id)).limit(1);
      const [scr2] = await tx.select().from(screens).where(eq(screens.branchId, br2!.id)).limit(1);
      const [layout2] = await tx
        .select()
        .from(screenLayoutVersions)
        .where(eq(screenLayoutVersions.screenId, scr2!.id))
        .limit(1);
      const [movie1] = await tx.select().from(movies).limit(1);

      // Duplicate screenNumber in same cinema
      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(screens).values({
            branchId: br1!.id,
            cinemaId: cin1!.id,
            name: 'Duplicate Screen 1',
            screenNumber: 1,
            screenWidth: '15.000',
            screenHeight: '8.000',
            screenPositionConfig: { centerX: 50, centerY: 0, centerZ: 3, tiltDegrees: 0 },
          });
        });
      });

      // Cross-branch screen assignment in showtimes must fail
      const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      const end = new Date(start.getTime() + 120 * 60_000);
      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(showtimes).values({
            movieId: movie1!.id,
            branchId: br1!.id,
            screenId: scr2!.id,
            layoutVersionId: layout2!.id,
            startTime: start,
            endTime: end,
            turnaroundEndsAt: end,
            language: 'English',
          });
        });
      });
    });
  });

  it('5. enforces layout version uniqueness, seat uniqueness, and historical layout version preservation', async () => {
    await withRollbackTransaction(async (tx) => {
      const [br1] = await tx.select().from(branches).where(eq(branches.code, 'BR-01')).limit(1);
      const [scr1] = await tx.select().from(screens).where(eq(screens.branchId, br1!.id)).limit(1);
      const [v1] = await tx
        .select()
        .from(screenLayoutVersions)
        .where(
          and(
            eq(screenLayoutVersions.screenId, scr1!.id),
            eq(screenLayoutVersions.versionNumber, 1),
          ),
        )
        .limit(1);

      // Duplicate layout version 1 on same screen fails
      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(screenLayoutVersions).values({
            screenId: scr1!.id,
            versionNumber: 1,
            name: 'Duplicate v1',
            layoutConfig: {
              coordinateSystem: 'NORMALIZED_TOP_LEFT',
              viewerEyeHeight: 1.15,
              rowTierRise: 0.35,
              screenElevationZ: 2.0,
            },
          });
        });
      });

      // Duplicate seat label inside same layout fails
      const [existingSeat] = await tx
        .select()
        .from(seats)
        .where(eq(seats.layoutVersionId, v1!.id))
        .limit(1);
      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(seats).values({
            layoutVersionId: v1!.id,
            sectionId: existingSeat!.sectionId,
            rowId: existingSeat!.rowId,
            seatNumber: 999,
            seatLabel: existingSeat!.seatLabel,
            categoryId: existingSeat!.categoryId,
            xPosition: '10.0000',
            yPosition: '10.0000',
          });
        });
      });

      // Creating v2 layout preserves existing showtime's reference to v1
      const [v2] = await tx
        .insert(screenLayoutVersions)
        .values({
          screenId: scr1!.id,
          versionNumber: 2,
          name: 'Updated v2',
          status: 'PUBLISHED',
          totalCapacity: 0,
          layoutConfig: {
            coordinateSystem: 'NORMALIZED_TOP_LEFT',
            viewerEyeHeight: 1.15,
            rowTierRise: 0.35,
            screenElevationZ: 2.0,
          },
        })
        .returning();

      const [existingShowtime] = await tx
        .select()
        .from(showtimes)
        .where(eq(showtimes.screenId, scr1!.id))
        .limit(1);
      assert.equal(existingShowtime!.layoutVersionId, v1!.id);
      assert.notEqual(v2!.id, v1!.id);
    });
  });

  it('6. enforces layout-to-showtime consistency, overlap exclusion, and multi-showtime seat allocation', async () => {
    await withRollbackTransaction(async (tx) => {
      const [br1] = await tx.select().from(branches).where(eq(branches.code, 'BR-01')).limit(1);
      const [br2] = await tx.select().from(branches).where(eq(branches.code, 'BR-02')).limit(1);
      const [scr1] = await tx.select().from(screens).where(eq(screens.branchId, br1!.id)).limit(1);
      const [scr2] = await tx.select().from(screens).where(eq(screens.branchId, br2!.id)).limit(1);
      const [layout1] = await tx
        .select()
        .from(screenLayoutVersions)
        .where(eq(screenLayoutVersions.screenId, scr1!.id))
        .limit(1);
      const [layout2] = await tx
        .select()
        .from(screenLayoutVersions)
        .where(eq(screenLayoutVersions.screenId, scr2!.id))
        .limit(1);
      const [movie1] = await tx.select().from(movies).limit(1);
      const [st1] = await tx
        .select()
        .from(showtimes)
        .where(eq(showtimes.screenId, scr1!.id))
        .limit(1);
      const [seat1] = await tx
        .select()
        .from(seats)
        .where(eq(seats.layoutVersionId, layout1!.id))
        .limit(1);
      const [seatFromOtherLayout] = await tx
        .select()
        .from(seats)
        .where(eq(seats.layoutVersionId, layout2!.id))
        .limit(1);

      // Showtime referencing layout from another screen fails
      const farStart = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
      const farEnd = new Date(farStart.getTime() + 120 * 60_000);
      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(showtimes).values({
            movieId: movie1!.id,
            branchId: br1!.id,
            screenId: scr1!.id,
            layoutVersionId: layout2!.id,
            startTime: farStart,
            endTime: farEnd,
            turnaroundEndsAt: farEnd,
            language: 'English',
          });
        });
      });

      // Overlapping showtime on same screen rejected by GiST exclusion constraint
      const overlapStart = new Date(st1!.startTime.getTime() + 30 * 60_000);
      const overlapEnd = new Date(overlapStart.getTime() + 120 * 60_000);
      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(showtimes).values({
            movieId: movie1!.id,
            branchId: br1!.id,
            screenId: scr1!.id,
            layoutVersionId: layout1!.id,
            startTime: overlapStart,
            endTime: overlapEnd,
            turnaroundEndsAt: overlapEnd,
            language: 'English',
          });
        });
      });

      // Non-overlapping showtime on same screen succeeds
      const [stLater] = await tx
        .insert(showtimes)
        .values({
          movieId: movie1!.id,
          branchId: br1!.id,
          screenId: scr1!.id,
          layoutVersionId: layout1!.id,
          startTime: farStart,
          endTime: farEnd,
          turnaroundEndsAt: new Date(farEnd.getTime() + 25 * 60_000),
          language: 'English',
        })
        .returning();

      // Same physical seat CAN be allocated in a different showtime
      const [allocatedLater] = await tx
        .insert(showtimeSeats)
        .values({
          showtimeId: stLater!.id,
          layoutVersionId: layout1!.id,
          seatId: seat1!.id,
          status: 'AVAILABLE',
          price: '15.00',
          currency: 'USD',
        })
        .returning();
      assert.equal(allocatedLater!.seatId, seat1!.id);

      // Same physical seat CANNOT be allocated twice in the same showtime
      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(showtimeSeats).values({
            showtimeId: stLater!.id,
            layoutVersionId: layout1!.id,
            seatId: seat1!.id,
            status: 'AVAILABLE',
            price: '15.00',
            currency: 'USD',
          });
        });
      });

      // Seat from different layout CANNOT be allocated to stLater
      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(showtimeSeats).values({
            showtimeId: stLater!.id,
            layoutVersionId: layout1!.id,
            seatId: seatFromOtherLayout!.id,
            status: 'AVAILABLE',
            price: '15.00',
            currency: 'USD',
          });
        });
      });
    });
  });

  it('7. enforces booking, financial, ticket uniqueness, and multi-showtime customer bookings', async () => {
    await withRollbackTransaction(async (tx) => {
      const [br1] = await tx.select().from(branches).where(eq(branches.code, 'BR-01')).limit(1);
      const [br2] = await tx.select().from(branches).where(eq(branches.code, 'BR-02')).limit(1);
      const [st1] = await tx
        .select()
        .from(showtimes)
        .where(eq(showtimes.branchId, br1!.id))
        .limit(1);
      const [st2] = await tx
        .select()
        .from(showtimes)
        .where(eq(showtimes.branchId, br2!.id))
        .limit(1);
      const [sts1] = await tx
        .select()
        .from(showtimeSeats)
        .where(eq(showtimeSeats.showtimeId, st1!.id))
        .limit(1);
      const [sts2] = await tx
        .select()
        .from(showtimeSeats)
        .where(eq(showtimeSeats.showtimeId, st2!.id))
        .limit(1);
      const [customer] = await tx.select().from(users).limit(1);

      // Same customer books at two different showtimes
      const [b1] = await tx
        .insert(bookings)
        .values({
          bookingReference: 'SCX-TEST-0001',
          customerId: customer!.id,
          branchId: br1!.id,
          showtimeId: st1!.id,
          channel: 'ONLINE',
          status: 'CONFIRMED',
          subtotal: '14.00',
          totalAmount: '14.00',
          currency: 'USD',
        })
        .returning();

      const [b2] = await tx
        .insert(bookings)
        .values({
          bookingReference: 'SCX-TEST-0002',
          customerId: customer!.id,
          branchId: br2!.id,
          showtimeId: st2!.id,
          channel: 'ONLINE',
          status: 'CONFIRMED',
          subtotal: '14.00',
          totalAmount: '14.00',
          currency: 'GBP',
        })
        .returning();

      assert.notEqual(b1!.id, b2!.id);

      // Duplicate booking reference rejected
      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(bookings).values({
            bookingReference: 'SCX-TEST-0001',
            customerId: customer!.id,
            branchId: br1!.id,
            showtimeId: st1!.id,
            channel: 'ONLINE',
            subtotal: '14.00',
            totalAmount: '14.00',
            currency: 'USD',
          });
        });
      });

      // Negative financial amount rejected
      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(payments).values({
            bookingId: b1!.id,
            provider: 'stripe',
            paymentMethod: 'STRIPE',
            amount: '-5.00',
            currency: 'USD',
            idempotencyKey: 'idem-neg-test',
          });
        });
      });

      const [bs1] = await tx
        .insert(bookingSeats)
        .values({
          bookingId: b1!.id,
          showtimeId: st1!.id,
          showtimeSeatId: sts1!.id,
          seatId: sts1!.seatId,
          seatLabelSnapshot: 'L-A1',
          categoryNameSnapshot: 'Standard',
          ticketPrice: '14.00',
          currency: 'USD',
        })
        .returning();

      const [bs2] = await tx
        .insert(bookingSeats)
        .values({
          bookingId: b2!.id,
          showtimeId: st2!.id,
          showtimeSeatId: sts2!.id,
          seatId: sts2!.seatId,
          seatLabelSnapshot: 'L-A1',
          categoryNameSnapshot: 'Standard',
          ticketPrice: '14.00',
          currency: 'GBP',
        })
        .returning();

      await tx.insert(tickets).values({
        ticketNumber: 'TKT-TEST-0001',
        bookingId: b1!.id,
        bookingSeatId: bs1!.id,
        branchId: br1!.id,
        showtimeId: st1!.id,
        seatId: sts1!.seatId,
        qrCodeTokenHash: 'hash-test-1',
        bookingReferenceSnapshot: 'SCX-VAL-1',
        movieTitleSnapshot: 'Validation Film',
        branchNameSnapshot: 'Branch One',
        branchTimezoneSnapshot: 'America/New_York',
        cinemaNameSnapshot: 'Cinema One',
        screenNameSnapshot: 'Screen One',
        showtimeStartSnapshot: st1!.startTime,
        showtimeEndSnapshot: st1!.endTime,
        seatLabelSnapshot: 'NY-A1',
        seatCategorySnapshot: 'Standard',
      });

      // Duplicate ticket_number rejected
      await assert.rejects(async () => {
        await tx.transaction(async (sp) => {
          await sp.insert(tickets).values({
            ticketNumber: 'TKT-TEST-0001',
            bookingId: b2!.id,
            bookingSeatId: bs2!.id,
            branchId: br2!.id,
            showtimeId: st2!.id,
            seatId: sts2!.seatId,
            qrCodeTokenHash: 'hash-test-2',
            bookingReferenceSnapshot: 'SCX-VAL-2',
            movieTitleSnapshot: 'Validation Film',
            branchNameSnapshot: 'Branch Two',
            branchTimezoneSnapshot: 'Europe/London',
            cinemaNameSnapshot: 'Cinema Two',
            screenNameSnapshot: 'Screen Two',
            showtimeStartSnapshot: st2!.startTime,
            showtimeEndSnapshot: st2!.endTime,
            seatLabelSnapshot: 'L-A1',
            seatCategorySnapshot: 'Standard',
          });
        });
      });

      // Unused schema imports verification (seatingSections, seatRows)
      const [secCount] = await tx.select({ total: count() }).from(seatingSections);
      const [rowCount] = await tx.select({ total: count() }).from(seatRows);
      assert.ok((secCount?.total ?? 0) >= 7);
      assert.ok((rowCount?.total ?? 0) >= 56);
    });
  });
});
