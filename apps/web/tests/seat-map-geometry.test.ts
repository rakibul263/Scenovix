import assert from 'node:assert/strict';
import test from 'node:test';

import {
  formatMoney,
  type ScreenGeometry,
  type ShowtimeSeatMapResponseDto,
  toWholeTakaNumber,
} from '@scenovix/shared';

import { findBestAvailableSeatBlock } from '../components/seat-map/best-seat-finder';
import {
  buildSeatLookupAndOrderedIds,
  resolveCustomerSeatVisualState,
} from '../components/seat-map/seat-map-adapter';
import { applyRealtimePatchToSeatMap } from '../components/seat-map/seat-map-realtime-patch';
import {
  computeSeatViewingEstimate,
  VIEWING_PERSPECTIVE_DISCLAIMER,
} from '../components/seat-map/seat-viewing-geometry';

const SAMPLE_SCREEN: ScreenGeometry = {
  screenName: 'Screen 1 IMAX',
  screenType: 'IMAX',
  stageWidth: 100,
  stageDepth: 100,
  screenWidth: 18,
  screenHeight: 10,
  coordinateUnit: 'NORMALIZED',
  screenPositionConfig: {
    centerX: 50,
    centerY: 4.2,
    centerZ: 2.5,
    tiltDegrees: 5,
  },
  layoutConfig: {
    coordinateSystem: 'NORMALIZED_TOP_LEFT',
    viewerEyeHeight: 1.15,
    rowTierRise: 0.35,
    screenElevationZ: 2.0,
  },
};

void test('computeSeatViewingEstimate distinguishes centered, left, right, near, and far seats without inventing physical meters when normalized', () => {
  const centerNear = computeSeatViewingEstimate(
    {
      seatId: 's1',
      seatLabel: 'C-A1',
      rowLabel: 'A',
      sectionName: 'Center',
      sectionType: 'CENTER',
      xPosition: 50,
      yPosition: 18,
      zPosition: 0.4,
      elevationZ: 0.4,
    },
    SAMPLE_SCREEN,
  );
  assert.equal(centerNear.available, true);
  assert.equal(centerNear.horizontalDirection, 'center');
  assert.equal(centerNear.angleZone, 'centered');
  assert.equal(centerNear.distanceZone, 'near_screen');
  assert.equal(centerNear.hasPhysicalScale, false);
  assert.equal(centerNear.estimatedDistanceMeters, null);
  assert.equal(centerNear.disclaimer, VIEWING_PERSPECTIVE_DISCLAIMER);

  const farLeft = computeSeatViewingEstimate(
    {
      seatId: 's2',
      seatLabel: 'L-J1',
      rowLabel: 'J',
      sectionName: 'Left Wing',
      sectionType: 'LEFT',
      xPosition: 12,
      yPosition: 82,
      zPosition: 3.5,
      elevationZ: 3.5,
    },
    SAMPLE_SCREEN,
  );
  assert.equal(farLeft.horizontalDirection, 'left');
  assert.equal(farLeft.angleZone, 'side_angle');
  assert.equal(farLeft.distanceZone, 'far_rows');
  assert.ok((farLeft.horizontalAngleDegrees ?? 0) > 24);

  const midRight = computeSeatViewingEstimate(
    {
      seatId: 's3',
      seatLabel: 'R-D4',
      rowLabel: 'D',
      sectionName: 'Right Wing',
      sectionType: 'RIGHT',
      xPosition: 68,
      yPosition: 45,
      zPosition: 1.2,
      elevationZ: 1.2,
    },
    SAMPLE_SCREEN,
  );
  assert.equal(midRight.horizontalDirection, 'right');
  assert.equal(midRight.angleZone, 'slightly_off_center');
  assert.equal(midRight.distanceZone, 'balanced_distance');
});

void test('computeSeatViewingEstimate returns physical distance in meters when METERS_SCREEN_ORIGIN is configured and unavailable state when geometry invalid', () => {
  const physicalEstimate = computeSeatViewingEstimate(
    {
      seatId: 'p1',
      seatLabel: 'C-E5',
      rowLabel: 'E',
      sectionName: 'Center',
      sectionType: 'CENTER',
      xPosition: 20,
      yPosition: 16,
      zPosition: 1.5,
      elevationZ: 1.5,
    },
    {
      ...SAMPLE_SCREEN,
      stageWidth: 40,
      stageDepth: 30,
      coordinateUnit: 'METERS',
      screenPositionConfig: { centerX: 20, centerY: 0, centerZ: 3, tiltDegrees: 4 },
      layoutConfig: {
        coordinateSystem: 'METERS_SCREEN_ORIGIN',
        viewerEyeHeight: 1.15,
        rowTierRise: 0.35,
        screenElevationZ: 3,
      },
    },
  );
  assert.equal(physicalEstimate.hasPhysicalScale, true);
  assert.equal(physicalEstimate.estimatedDistanceMeters, 16);
  assert.ok((physicalEstimate.screenCoverageAngleDegrees ?? 0) > 50);

  const invalid = computeSeatViewingEstimate(
    {
      seatId: 'bad',
      seatLabel: 'BAD',
      rowLabel: 'A',
      sectionName: 'Center',
      sectionType: 'CENTER',
      xPosition: Number.NaN,
      yPosition: 20,
      zPosition: 0,
      elevationZ: 0,
    },
    SAMPLE_SCREEN,
  );
  assert.equal(invalid.available, false);
});

void test('seat-map adapter and realtime patcher preserve arbitrary uneven layouts, ownership states, and summary counts', () => {
  const sampleMap: ShowtimeSeatMapResponseDto = {
    showtime: {
      id: 'st-1',
      movieId: 'mv-1',
      movieTitle: 'Sample Film',
      movieSlug: 'sample-film',
      durationMinutes: 120,
      branchId: 'br-1',
      branchName: 'Midtown',
      branchTimezone: 'America/New_York',
      cinemaId: 'cin-1',
      cinemaName: 'Hall 1',
      screenId: 'scr-1',
      screenName: 'Screen 1',
      screenType: 'IMAX',
      layoutVersionId: 'lv-1',
      layoutVersionNumber: 1,
      layoutVersionName: 'v1',
      stageWidth: 100,
      stageDepth: 100,
      startTime: '2026-12-15T20:00:00.000Z',
      endTime: '2026-12-15T22:00:00.000Z',
      localDate: '2026-12-15',
      localStartTime: '15:00',
      localEndTime: '17:00',
      status: 'PUBLISHED',
      inventoryVersion: 3,
    },
    summary: {
      totalSeats: 3,
      availableSeats: 2,
      heldSeats: 1,
      soldSeats: 0,
      blockedSeats: 0,
      unavailableSeats: 0,
    },
    categories: [
      { id: 'cat-1', code: 'STD', name: 'Standard', colorHex: '#64748b', isSellable: true },
    ],
    sections: [
      {
        id: 'sec-2',
        name: 'Right Balcony',
        sectionCode: 'R',
        sectionType: 'RIGHT',
        displayOrder: 2,
        xPosition: 60,
        yPosition: 20,
        width: 30,
        height: 25,
        rows: [
          {
            id: 'row-r1',
            rowLabel: 'B',
            rowOrder: 1,
            xPosition: 62,
            yPosition: 24,
            elevationZ: 1,
            seatSpacing: 3,
            rowSpacing: 4,
            alignment: 'LEFT',
            seats: [
              {
                showtimeSeatId: 'inv-3',
                seatId: 'seat-3',
                sectionId: 'sec-2',
                rowId: 'row-r1',
                categoryId: 'cat-1',
                categoryName: 'Standard',
                categoryCode: 'STD',
                categoryColorHex: '#64748b',
                seatLabel: 'R-B1',
                seatNumber: 1,
                rowLabel: 'B',
                sectionCode: 'R',
                sectionName: 'Right Balcony',
                xPosition: 64,
                yPosition: 24,
                zPosition: 1,
                rotation: 0,
                isAccessible: true,
                accessibilityType: 'WHEELCHAIR',
                companionSeatLabel: null,
                state: 'HELD',
                price: '18.00',
                currency: 'USD',
                holdExpiresAt: '2026-12-15T15:10:00.000Z',
                version: 2,
              },
            ],
          },
        ],
      },
      {
        id: 'sec-1',
        name: 'Center',
        sectionCode: 'C',
        sectionType: 'CENTER',
        displayOrder: 1,
        xPosition: 15,
        yPosition: 15,
        width: 40,
        height: 30,
        rows: [
          {
            id: 'row-c1',
            rowLabel: 'A',
            rowOrder: 0,
            xPosition: 18,
            yPosition: 20,
            elevationZ: 0.5,
            seatSpacing: 3,
            rowSpacing: 4,
            alignment: 'CENTER',
            seats: [
              {
                showtimeSeatId: 'inv-2',
                seatId: 'seat-2',
                sectionId: 'sec-1',
                rowId: 'row-c1',
                categoryId: 'cat-1',
                categoryName: 'Standard',
                categoryCode: 'STD',
                categoryColorHex: '#64748b',
                seatLabel: 'C-A2',
                seatNumber: 2,
                rowLabel: 'A',
                sectionCode: 'C',
                sectionName: 'Center',
                xPosition: 24,
                yPosition: 20,
                zPosition: 0.5,
                rotation: 0,
                isAccessible: false,
                accessibilityType: null,
                companionSeatLabel: null,
                state: 'AVAILABLE',
                price: '18.00',
                currency: 'USD',
                holdExpiresAt: null,
                version: 1,
              },
              {
                showtimeSeatId: 'inv-1',
                seatId: 'seat-1',
                sectionId: 'sec-1',
                rowId: 'row-c1',
                categoryId: 'cat-1',
                categoryName: 'Standard',
                categoryCode: 'STD',
                categoryColorHex: '#64748b',
                seatLabel: 'C-A1',
                seatNumber: 1,
                rowLabel: 'A',
                sectionCode: 'C',
                sectionName: 'Center',
                xPosition: 20,
                yPosition: 20,
                zPosition: 0.5,
                rotation: 0,
                isAccessible: false,
                accessibilityType: null,
                companionSeatLabel: null,
                state: 'AVAILABLE',
                price: '18.00',
                currency: 'USD',
                holdExpiresAt: null,
                version: 1,
              },
            ],
          },
        ],
      },
    ],
    elements: [
      {
        id: 'el-1',
        elementType: 'AISLE',
        label: 'Main Aisle',
        orientation: 'VERTICAL',
        xPosition: 56,
        yPosition: 15,
        width: 3,
        height: 30,
        rotation: 0,
      },
    ],
  };

  const adapted = buildSeatLookupAndOrderedIds(sampleMap, {
    selectedSeatIds: new Set(['seat-1']),
    myHeldSeatIds: new Set(['seat-3']),
  });

  // Sorted by section displayOrder (Center before Right Balcony) and seatNumber (1 before 2)
  assert.deepEqual(adapted.orderedSeatIds, ['seat-1', 'seat-2', 'seat-3']);
  assert.equal(adapted.seatById.get('seat-1')?.visualState, 'SELECTED');
  assert.equal(adapted.seatById.get('seat-2')?.visualState, 'AVAILABLE');
  assert.equal(adapted.seatById.get('seat-3')?.visualState, 'HELD_BY_CURRENT_CUSTOMER');

  // If held by another user, resolveCustomerSeatVisualState marks HELD_BY_OTHER_CUSTOMER
  assert.equal(
    resolveCustomerSeatVisualState(adapted.seatById.get('seat-3')!.seat, {
      selectedSeatIds: new Set(),
      myHeldSeatIds: new Set(),
    }),
    'HELD_BY_OTHER_CUSTOMER',
  );

  // Realtime patch transitions seat-2 -> SOLD & seat-3 -> AVAILABLE
  const patched = applyRealtimePatchToSeatMap(sampleMap, {
    eventType: 'seat.sold',
    showtimeId: 'st-1',
    eventVersion: 4,
    occurredAt: '2026-12-15T15:02:00.000Z',
    seats: [
      { seatId: 'seat-2', seatLabel: 'C-A2', state: 'SOLD', expiresAt: null, seatVersion: 2 },
      { seatId: 'seat-3', seatLabel: 'R-B1', state: 'AVAILABLE', expiresAt: null, seatVersion: 3 },
    ],
  });

  assert.equal(patched.showtime.inventoryVersion, 4);
  assert.equal(patched.summary.soldSeats, 1);
  assert.equal(patched.summary.availableSeats, 2);
  assert.equal(patched.summary.heldSeats, 0);
});

test('BDT money utilities format whole Taka integers without floating decimals', () => {
  assert.equal(toWholeTakaNumber('350.00'), 350);
  assert.equal(toWholeTakaNumber('1250.60'), 1251);
  assert.equal(toWholeTakaNumber(null), 0);

  assert.equal(formatMoney('350.00'), '৳350');
  assert.equal(formatMoney('1250.00', 'BDT'), '৳1,250');
  assert.equal(formatMoney('0.00', 'USD'), '৳0');
  assert.equal(formatMoney(750), '৳750');
});

test('findBestAvailableSeatBlock prefers contiguous center seats and ignores non-available ones', () => {
  const sampleMap: ShowtimeSeatMapResponseDto = {
    showtime: {
      id: 'st-best-1',
      movieId: 'mov-1',
      movieTitle: 'Orbital Horizon',
      movieSlug: 'orbital-horizon',
      durationMinutes: 142,
      branchId: 'br-1',
      branchName: 'Scenovix Dhaka',
      branchTimezone: 'Asia/Dhaka',
      cinemaId: 'cin-1',
      cinemaName: 'Screen 1',
      screenId: 'scr-1',
      screenName: 'Screen 1',
      screenType: 'IMAX',
      screenWidth: 18,
      screenHeight: 9,
      stageWidth: 100,
      stageDepth: 100,
      coordinateUnit: 'NORMALIZED',
      screenPositionConfig: { centerX: 50, centerY: 4, centerZ: 2, tiltDegrees: 5 },
      layoutConfig: null,
      layoutVersionId: 'lv-1',
      layoutVersionNumber: 1,
      layoutVersionName: 'v1',
      startTime: '2026-12-20T14:00:00.000Z',
      endTime: '2026-12-20T16:20:00.000Z',
      localDate: '2026-12-20',
      localStartTime: '20:00',
      localEndTime: '22:20',
      status: 'PUBLISHED',
      inventoryVersion: 1,
      maxSeatsPerBooking: 8,
      holdDurationSeconds: 600,
      maxHoldExtensions: 2,
      serverNow: '2026-12-20T12:00:00.000Z',
    },
    categories: [],
    summary: {
      totalSeats: 4,
      availableSeats: 3,
      heldSeats: 0,
      soldSeats: 1,
      blockedSeats: 0,
      unavailableSeats: 0,
    },
    sections: [
      {
        id: 'sec-c',
        name: 'Center',
        sectionCode: 'C',
        sectionType: 'CENTER',
        displayOrder: 0,
        xPosition: 20,
        yPosition: 30,
        width: 60,
        height: 40,
        rows: [
          {
            id: 'row-e',
            rowLabel: 'E',
            rowOrder: 0,
            xPosition: 30,
            yPosition: 55,
            elevationZ: 1,
            seatSpacing: 4,
            rowSpacing: 4,
            alignment: 'CENTER',
            seats: [
              {
                showtimeSeatId: 'inv-1',
                seatId: 'c-1',
                sectionId: 'sec-c',
                rowId: 'row-e',
                categoryId: 'cat-1',
                categoryName: 'Standard',
                categoryCode: 'STANDARD',
                categoryColorHex: '#64748b',
                seatLabel: 'C-E1',
                seatNumber: 1,
                rowLabel: 'E',
                sectionCode: 'C',
                sectionName: 'Center',
                xPosition: 25,
                yPosition: 55,
                zPosition: 1,
                rotation: 0,
                isAccessible: false,
                accessibilityType: null,
                companionSeatLabel: null,
                state: 'SOLD',
                price: '400.00',
                currency: 'BDT',
                holdExpiresAt: null,
                version: 1,
              },
              {
                showtimeSeatId: 'inv-2',
                seatId: 'c-2',
                sectionId: 'sec-c',
                rowId: 'row-e',
                categoryId: 'cat-1',
                categoryName: 'Standard',
                categoryCode: 'STANDARD',
                categoryColorHex: '#64748b',
                seatLabel: 'C-E2',
                seatNumber: 2,
                rowLabel: 'E',
                sectionCode: 'C',
                sectionName: 'Center',
                xPosition: 46,
                yPosition: 55,
                zPosition: 1,
                rotation: 0,
                isAccessible: false,
                accessibilityType: null,
                companionSeatLabel: null,
                state: 'AVAILABLE',
                price: '400.00',
                currency: 'BDT',
                holdExpiresAt: null,
                version: 1,
              },
              {
                showtimeSeatId: 'inv-3',
                seatId: 'c-3',
                sectionId: 'sec-c',
                rowId: 'row-e',
                categoryId: 'cat-1',
                categoryName: 'Standard',
                categoryCode: 'STANDARD',
                categoryColorHex: '#64748b',
                seatLabel: 'C-E3',
                seatNumber: 3,
                rowLabel: 'E',
                sectionCode: 'C',
                sectionName: 'Center',
                xPosition: 50,
                yPosition: 55,
                zPosition: 1,
                rotation: 0,
                isAccessible: false,
                accessibilityType: null,
                companionSeatLabel: null,
                state: 'AVAILABLE',
                price: '400.00',
                currency: 'BDT',
                holdExpiresAt: null,
                version: 1,
              },
              {
                showtimeSeatId: 'inv-4',
                seatId: 'c-4',
                sectionId: 'sec-c',
                rowId: 'row-e',
                categoryId: 'cat-1',
                categoryName: 'Standard',
                categoryCode: 'STANDARD',
                categoryColorHex: '#64748b',
                seatLabel: 'C-E4',
                seatNumber: 4,
                rowLabel: 'E',
                sectionCode: 'C',
                sectionName: 'Center',
                xPosition: 54,
                yPosition: 55,
                zPosition: 1,
                rotation: 0,
                isAccessible: false,
                accessibilityType: null,
                companionSeatLabel: null,
                state: 'AVAILABLE',
                price: '400.00',
                currency: 'BDT',
                holdExpiresAt: null,
                version: 1,
              },
            ],
          },
        ],
      },
    ],
    elements: [],
  };

  const twoSeats = findBestAvailableSeatBlock(sampleMap, 2);
  assert.ok(twoSeats);
  assert.equal(twoSeats.seatLabels.length, 2);
  // Best centered pair is C-E3 & C-E4 (closest to X=50 center) or C-E2 & C-E3
  assert.ok(twoSeats.seatIds.includes('c-3'));

  const fourSeats = findBestAvailableSeatBlock(sampleMap, 4);
  assert.equal(fourSeats, null);
});
