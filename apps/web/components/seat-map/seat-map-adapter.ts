import type {
  CustomerSeatVisualState,
  ScreenGeometry,
  SeatGeometry,
  ShowtimeInventorySeatDto,
  ShowtimeSeatMapElementDto,
  ShowtimeSeatMapResponseDto,
  ShowtimeSeatMapSectionDto,
} from '@scenovix/shared';

export interface AdaptedSeatEntry {
  seat: ShowtimeInventorySeatDto;
  section: ShowtimeSeatMapSectionDto;
  row: ShowtimeSeatMapSectionDto['rows'][number];
  visualState: CustomerSeatVisualState;
  selectable: boolean;
  geometry: SeatGeometry;
}

export interface StageBounds {
  minX: number;
  minY: number;
  width: number;
  height: number;
  screenTopY: number;
  screenWidthSpan: number;
  screenCenterX: number;
}

export function resolveCustomerSeatVisualState(
  seat: ShowtimeInventorySeatDto,
  options: {
    selectedSeatIds: ReadonlySet<string>;
    myHeldSeatIds: ReadonlySet<string>;
  },
): CustomerSeatVisualState {
  if (seat.state === 'SOLD') return 'SOLD';
  if (seat.state === 'BLOCKED') return 'BLOCKED';
  if (seat.state === 'UNAVAILABLE') return 'UNAVAILABLE';
  if (options.myHeldSeatIds.has(seat.seatId)) return 'HELD_BY_CURRENT_CUSTOMER';
  if (seat.state === 'HELD') return 'HELD_BY_OTHER_CUSTOMER';
  if (options.selectedSeatIds.has(seat.seatId)) return 'SELECTED';
  return 'AVAILABLE';
}

export function isSeatSelectableByCustomer(visualState: CustomerSeatVisualState): boolean {
  return visualState === 'AVAILABLE' || visualState === 'SELECTED';
}

export function buildSeatLookupAndOrderedIds(
  seatMap: ShowtimeSeatMapResponseDto,
  options: {
    selectedSeatIds: ReadonlySet<string>;
    myHeldSeatIds: ReadonlySet<string>;
  },
): {
  seatById: Map<string, AdaptedSeatEntry>;
  orderedSections: ShowtimeSeatMapSectionDto[];
  orderedElements: ShowtimeSeatMapElementDto[];
  orderedSeatIds: string[];
  bounds: StageBounds;
  screenGeometry: ScreenGeometry;
} {
  const seatById = new Map<string, AdaptedSeatEntry>();
  const orderedSeatIds: string[] = [];

  const orderedSections = [...seatMap.sections]
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((section) => ({
      ...section,
      rows: [...section.rows]
        .sort((a, b) => a.rowOrder - b.rowOrder)
        .map((row) => ({
          ...row,
          seats: [...row.seats].sort((a, b) => a.seatNumber - b.seatNumber),
        })),
    }));

  let minContentX = Number.POSITIVE_INFINITY;
  let maxContentX = Number.NEGATIVE_INFINITY;
  let minContentY = Number.POSITIVE_INFINITY;
  let maxContentY = Number.NEGATIVE_INFINITY;

  for (const section of orderedSections) {
    minContentX = Math.min(minContentX, section.xPosition);
    maxContentX = Math.max(maxContentX, section.xPosition + section.width);
    minContentY = Math.min(minContentY, section.yPosition);
    maxContentY = Math.max(maxContentY, section.yPosition + section.height);

    for (const row of section.rows) {
      for (const seat of row.seats) {
        minContentX = Math.min(minContentX, seat.xPosition - 2.5);
        maxContentX = Math.max(maxContentX, seat.xPosition + 2.5);
        minContentY = Math.min(minContentY, seat.yPosition - 2.5);
        maxContentY = Math.max(maxContentY, seat.yPosition + 2.5);

        const visualState = resolveCustomerSeatVisualState(seat, options);
        orderedSeatIds.push(seat.seatId);
        seatById.set(seat.seatId, {
          seat,
          section,
          row,
          visualState,
          selectable: isSeatSelectableByCustomer(visualState),
          geometry: {
            seatId: seat.seatId,
            seatLabel: seat.seatLabel,
            rowLabel: row.rowLabel,
            sectionName: section.name,
            sectionType: section.sectionType,
            xPosition: seat.xPosition,
            yPosition: seat.yPosition,
            zPosition: seat.zPosition,
            elevationZ: row.elevationZ,
          },
        });
      }
    }
  }

  for (const el of seatMap.elements) {
    minContentX = Math.min(minContentX, el.xPosition);
    maxContentX = Math.max(maxContentX, el.xPosition + el.width);
    minContentY = Math.min(minContentY, el.yPosition);
    maxContentY = Math.max(maxContentY, el.yPosition + el.height);
  }

  const stageW = Math.max(20, seatMap.showtime.stageWidth || 100);
  const stageD = Math.max(20, seatMap.showtime.stageDepth || 100);

  if (!Number.isFinite(minContentX)) {
    minContentX = 0;
    maxContentX = stageW;
    minContentY = 0;
    maxContentY = stageD;
  }

  const minX = Math.min(0, Math.floor(minContentX - 4));
  const maxX = Math.max(stageW, Math.ceil(maxContentX + 4));
  const screenTopY = Math.min(2, Math.floor(minContentY - 12));
  const minY = Math.min(0, screenTopY);
  const maxY = Math.max(stageD, Math.ceil(maxContentY + 6));

  const bounds: StageBounds = {
    minX,
    minY,
    width: Math.max(24, maxX - minX),
    height: Math.max(24, maxY - minY),
    screenTopY: Math.max(minY + 1.5, Math.min(4.2, minContentY - 8)),
    screenWidthSpan: Math.max(20, (maxX - minX) * 0.68),
    screenCenterX: minX + (maxX - minX) / 2,
  };

  const screenGeometry: ScreenGeometry = {
    screenName: seatMap.showtime.screenName,
    screenType: seatMap.showtime.screenType,
    stageWidth: stageW,
    stageDepth: stageD,
    screenWidth: seatMap.showtime.screenWidth,
    screenHeight: seatMap.showtime.screenHeight,
    orientation: seatMap.showtime.orientation,
    coordinateUnit: seatMap.showtime.coordinateUnit,
    screenPositionConfig: seatMap.showtime.screenPositionConfig ?? null,
    layoutConfig: seatMap.showtime.layoutConfig ?? null,
  };

  return {
    seatById,
    orderedSections,
    orderedElements: seatMap.elements,
    orderedSeatIds,
    bounds,
    screenGeometry,
  };
}
