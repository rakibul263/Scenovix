import type {
  ScreenGeometry,
  ShowtimeInventorySeatDto,
  ShowtimeSeatMapResponseDto,
} from '@scenovix/shared';

import { computeSeatViewingEstimate } from './seat-viewing-geometry';

export interface BestSeatMatch {
  seatIds: string[];
  seatLabels: string[];
  sectionName: string;
  rowLabel: string;
  score: number;
}

function buildScreenGeometryFromSeatMap(seatMap: ShowtimeSeatMapResponseDto): ScreenGeometry {
  const { showtime } = seatMap;
  const isPhysicalMeters =
    showtime.layoutConfig?.coordinateSystem === 'METERS_SCREEN_ORIGIN' ||
    showtime.coordinateUnit === 'METERS';

  return {
    screenName: showtime.screenName,
    screenType: showtime.screenType,
    stageWidth: showtime.stageWidth ?? 100,
    stageDepth: showtime.stageDepth ?? 100,
    screenWidth: showtime.screenWidth ?? (isPhysicalMeters ? 16 : 65),
    screenHeight: showtime.screenHeight ?? (isPhysicalMeters ? 7 : 12),
    coordinateUnit: showtime.coordinateUnit ?? 'NORMALIZED',
    screenPositionConfig: showtime.screenPositionConfig ?? {
      centerX: (showtime.stageWidth ?? 100) / 2,
      centerY: isPhysicalMeters ? 0 : 4.2,
      centerZ: showtime.layoutConfig?.screenElevationZ ?? 2.2,
      tiltDegrees: 0,
    },
    layoutConfig: showtime.layoutConfig ?? undefined,
  };
}

function scoreCandidateBlock(
  block: ShowtimeInventorySeatDto[],
  rowSeats: ShowtimeInventorySeatDto[],
  startIndex: number,
  screenGeometry: ScreenGeometry,
  sectionName: string,
  sectionType: string,
  elevationZ: number,
): number {
  let score = 0;

  // 1. Centerline + balanced mid-hall viewing geometry (ideal ~0.52-0.68 depth)
  for (const seat of block) {
    const est = computeSeatViewingEstimate(
      {
        seatId: seat.seatId,
        seatLabel: seat.seatLabel,
        rowLabel: seat.rowLabel,
        sectionName,
        sectionType,
        xPosition: seat.xPosition,
        yPosition: seat.yPosition,
        zPosition: seat.zPosition,
        elevationZ,
      },
      screenGeometry,
    );

    const xCenterPenalty = Math.abs(est.horizontalOffsetNormalized) * 42;
    const depthDelta = Math.abs(est.relativeDistanceRatio - 0.58) * 34;
    const categoryBonus = seat.categoryCode === 'VIP' ? 4 : seat.categoryCode === 'PREMIUM' ? 6 : 2;
    score += 100 - xCenterPenalty - depthDelta + categoryBonus;
  }
  score /= block.length;

  // 2. Prefer seats in CENTER sections over far side wings
  const sectionCode = block[0]?.sectionCode;
  if (
    sectionCode === 'C' ||
    sectionType === 'CENTER' ||
    block[0]?.sectionName.toLowerCase().includes('center')
  ) {
    score += 12;
  }

  // 3. Mildly penalize leaving an awkward 1-seat orphan next to occupied seats
  const prevSeat = rowSeats[startIndex - 1];
  const prevPrevSeat = rowSeats[startIndex - 2];
  if (
    prevSeat?.state === 'AVAILABLE' &&
    (!prevPrevSeat || prevPrevSeat.state !== 'AVAILABLE') &&
    rowSeats.length > 2
  ) {
    score -= 8;
  }
  const afterSeat = rowSeats[startIndex + block.length];
  const afterAfterSeat = rowSeats[startIndex + block.length + 1];
  if (
    afterSeat?.state === 'AVAILABLE' &&
    (!afterAfterSeat || afterAfterSeat.state !== 'AVAILABLE') &&
    rowSeats.length > 2
  ) {
    score -= 8;
  }

  return score;
}

/**
 * Finds the best contiguous block of N available seats ranked by central cinema sightline
 * and optimal mid-hall distance without crossing physical aisle gaps.
 */
export function findBestAvailableSeatBlock(
  seatMap: ShowtimeSeatMapResponseDto,
  desiredCount: number,
  excludedSeatIds: ReadonlySet<string> = new Set(),
): BestSeatMatch | null {
  const count = Math.max(1, Math.floor(desiredCount));
  const screenGeometry = buildScreenGeometryFromSeatMap(seatMap);

  let bestMatch: BestSeatMatch | null = null;

  for (const section of seatMap.sections) {
    for (const row of section.rows) {
      const sortedSeats = [...row.seats].sort(
        (a, b) => a.xPosition - b.xPosition || a.seatNumber - b.seatNumber,
      );
      if (sortedSeats.length < count) continue;

      // Typical gap between consecutive seats in this row so we don't bridge wide aisles
      const gaps: number[] = [];
      for (let i = 1; i < sortedSeats.length; i++) {
        const diff = Math.abs(sortedSeats[i]!.xPosition - sortedSeats[i - 1]!.xPosition);
        if (diff > 0.1) gaps.push(diff);
      }
      gaps.sort((a, b) => a - b);
      const medianGap = gaps[Math.floor(gaps.length / 2)] ?? 3;
      const maxContiguousGap = medianGap * 1.9 + 0.5;

      for (let i = 0; i <= sortedSeats.length - count; i++) {
        const block = sortedSeats.slice(i, i + count);
        const allAvailable = block.every(
          (s) => s.state === 'AVAILABLE' && !excludedSeatIds.has(s.seatId),
        );
        if (!allAvailable) continue;

        let spansAisle = false;
        for (let j = 1; j < block.length; j++) {
          const dx = Math.abs(block[j]!.xPosition - block[j - 1]!.xPosition);
          const seatStep = Math.abs(block[j]!.seatNumber - block[j - 1]!.seatNumber);
          if (dx > maxContiguousGap && seatStep > 2) {
            spansAisle = true;
            break;
          }
        }
        if (spansAisle) continue;

        const score = scoreCandidateBlock(
          block,
          sortedSeats,
          i,
          screenGeometry,
          section.name,
          section.sectionType,
          row.elevationZ ?? 0,
        );
        if (!bestMatch || score > bestMatch.score) {
          bestMatch = {
            seatIds: block.map((s) => s.seatId),
            seatLabels: block.map((s) => s.seatLabel),
            sectionName: section.name,
            rowLabel: row.rowLabel,
            score: Math.round(score * 10) / 10,
          };
        }
      }
    }
  }

  return bestMatch;
}
