import type {
  LayoutCapacitySummaryDto,
  LayoutElementTypeValue,
  LayoutNonSeatElementDto,
  LayoutRowDto,
  LayoutSeatDto,
  LayoutSectionDto,
  LayoutValidationIssueDto,
  LayoutValidationResultDto,
  RowAlignmentValue,
  SeatCategoryDto,
} from '@scenovix/shared';

export type LayoutSelection =
  | { type: 'section'; id: string }
  | { type: 'row'; sectionId: string; id: string }
  | { type: 'seat'; sectionId: string; rowId: string; id: string }
  | { type: 'element'; id: string }
  | null;

export interface LayoutEditorState {
  versionName: string;
  notes: string;
  stageWidth: number;
  stageDepth: number;
  sections: LayoutSectionDto[];
  elements: LayoutNonSeatElementDto[];
}

export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function nextAlphaRowLabel(existingLabels: string[]): string {
  const used = new Set(existingLabels.map((l) => l.trim().toUpperCase()));
  for (let i = 0; i < 200; i += 1) {
    let label = '';
    let n = i;
    while (n >= 0) {
      label = String.fromCharCode(65 + (n % 26)) + label;
      n = Math.floor(n / 26) - 1;
    }
    if (!used.has(label)) {
      return label;
    }
  }
  return `R${existingLabels.length + 1}`;
}

export function formatSeatLabel(
  sectionCode: string,
  rowLabel: string,
  seatNumber: number,
  useSectionPrefix: boolean,
): string {
  const cleanRow = rowLabel.trim().toUpperCase() || 'A';
  if (useSectionPrefix && sectionCode.trim()) {
    return `${sectionCode.trim().toUpperCase()}-${cleanRow}${seatNumber}`;
  }
  return `${cleanRow}${seatNumber}`;
}

export function layoutRowSeats(input: {
  row: LayoutRowDto;
  section: LayoutSectionDto;
  seatCount: number;
  defaultCategoryId: string;
  existingSeats: LayoutSeatDto[];
  useSectionPrefix: boolean;
}): LayoutSeatDto[] {
  const count = Math.max(0, Math.min(200, input.seatCount));
  const seats: LayoutSeatDto[] = [];
  const rowWidth = Math.max(0, (count - 1) * input.row.seatSpacing);

  let startX = input.row.xPosition;
  if (input.row.alignment === 'CENTER') {
    startX = Math.max(1, input.section.xPosition + input.section.width / 2 - rowWidth / 2);
  } else if (input.row.alignment === 'RIGHT') {
    startX = Math.max(1, input.section.xPosition + input.section.width - 3 - rowWidth);
  } else if (input.row.alignment === 'LEFT') {
    startX = Math.max(1, input.section.xPosition + 3);
  }

  const effectiveSpacing =
    input.row.alignment === 'JUSTIFY' && count > 1
      ? Math.max(1.8, (input.section.width - 6) / (count - 1))
      : input.row.seatSpacing;

  for (let i = 0; i < count; i += 1) {
    const existing = input.existingSeats[i];
    const seatNumber = i + 1;
    const xPos = Number((startX + i * effectiveSpacing).toFixed(2));
    const curveOffset =
      input.row.rowCurve !== 0 && count > 1
        ? input.row.rowCurve * Math.pow((i - (count - 1) / 2) / ((count - 1) / 2), 2)
        : 0;
    const yPos = Number(Math.max(1, input.row.yPosition + curveOffset).toFixed(2));

    const label =
      existing?.seatLabel ??
      formatSeatLabel(
        input.section.sectionCode,
        input.row.rowLabel,
        seatNumber,
        input.useSectionPrefix,
      );

    seats.push({
      id: existing?.id ?? generateUuid(),
      stableSeatKey: existing?.stableSeatKey ?? null,
      sectionId: input.section.id,
      rowId: input.row.id,
      seatNumber,
      seatLabel: label,
      categoryId: existing?.categoryId ?? input.defaultCategoryId,
      xPosition: xPos,
      yPosition: yPos,
      zPosition: existing?.zPosition ?? input.row.elevationZ,
      rotation: existing?.rotation ?? 0,
      isAccessible: existing?.isAccessible ?? false,
      isSellable: existing?.isSellable ?? true,
      accessibilityType: existing?.accessibilityType ?? null,
      companionSeatLabel: existing?.companionSeatLabel ?? null,
      accessibilityNotes: existing?.accessibilityNotes ?? null,
      status: existing?.status ?? 'ACTIVE',
    });
  }

  return seats;
}

export function createStarterTemplateState(defaultCategoryId: string): LayoutEditorState {
  const leftSecId = generateUuid();
  const centerSecId = generateUuid();
  const rightSecId = generateUuid();

  const buildSection = (params: {
    id: string;
    name: string;
    code: string;
    type: 'LEFT' | 'CENTER' | 'RIGHT';
    order: number;
    x: number;
    width: number;
    rows: number;
    seatsPerRow: number[];
  }): LayoutSectionDto => {
    const section: LayoutSectionDto = {
      id: params.id,
      name: params.name,
      sectionCode: params.code,
      sectionType: params.type,
      customTypeLabel: null,
      displayOrder: params.order,
      xPosition: params.x,
      yPosition: 14,
      width: params.width,
      height: 50,
      horizontalSpacing: 3,
      verticalSpacing: 3.5,
      metadata: null,
      rows: [],
    };

    for (let r = 0; r < params.rows; r += 1) {
      const rowLabel = nextAlphaRowLabel(section.rows.map((item) => item.rowLabel));
      const rowId = generateUuid();
      const rowBase: LayoutRowDto = {
        id: rowId,
        sectionId: params.id,
        rowLabel,
        rowOrder: r,
        xPosition: params.x + 3,
        yPosition: 18 + r * 6,
        elevationZ: r * 0.4,
        seatSpacing: 3.2,
        rowSpacing: 6,
        rowCurve: 0,
        alignment: 'CENTER' as RowAlignmentValue,
        seats: [],
      };
      rowBase.seats = layoutRowSeats({
        row: rowBase,
        section,
        seatCount: params.seatsPerRow[r] ?? 4,
        defaultCategoryId,
        existingSeats: [],
        useSectionPrefix: true,
      });
      section.rows.push(rowBase);
    }

    return section;
  };

  return {
    versionName: 'Multi-Section Auditorium Draft',
    notes: '',
    stageWidth: 120,
    stageDepth: 90,
    sections: [
      buildSection({
        id: leftSecId,
        name: 'Left Wing',
        code: 'L',
        type: 'LEFT',
        order: 0,
        x: 6,
        width: 24,
        rows: 4,
        seatsPerRow: [3, 4, 4, 3],
      }),
      buildSection({
        id: centerSecId,
        name: 'Center Orchestra',
        code: 'C',
        type: 'CENTER',
        order: 1,
        x: 38,
        width: 44,
        rows: 5,
        seatsPerRow: [6, 8, 8, 8, 6],
      }),
      buildSection({
        id: rightSecId,
        name: 'Right Wing',
        code: 'R',
        type: 'RIGHT',
        order: 2,
        x: 90,
        width: 24,
        rows: 4,
        seatsPerRow: [3, 4, 4, 3],
      }),
    ],
    elements: [
      {
        id: generateUuid(),
        elementType: 'AISLE',
        label: 'Left Aisle',
        orientation: 'VERTICAL',
        xPosition: 32,
        yPosition: 14,
        width: 4,
        height: 50,
        rotation: 0,
        metadata: null,
      },
      {
        id: generateUuid(),
        elementType: 'AISLE',
        label: 'Right Aisle',
        orientation: 'VERTICAL',
        xPosition: 84,
        yPosition: 14,
        width: 4,
        height: 50,
        rotation: 0,
        metadata: null,
      },
    ],
  };
}

const OBSTRUCTING_TYPES = new Set<LayoutElementTypeValue>(['AISLE', 'WALKWAY', 'STAIRS', 'EXIT']);

export function computeClientValidationAndCapacity(
  sections: LayoutSectionDto[],
  elements: LayoutNonSeatElementDto[],
  categories: SeatCategoryDto[],
): LayoutValidationResultDto {
  const errors: LayoutValidationIssueDto[] = [];
  const warnings: LayoutValidationIssueDto[] = [];
  const catMap = new Map(categories.map((c) => [c.id, c]));

  if (sections.length === 0) {
    errors.push({
      severity: 'error',
      code: 'LAYOUT_NO_SECTIONS',
      message: 'Add at least one seating section.',
      targetType: 'layout',
    });
  }

  const seenSectionCodes = new Set<string>();
  const seenSeatLabels = new Set<string>();
  const placedSeats: Array<{ id: string; label: string; x: number; y: number; sellable: boolean }> =
    [];

  let totalSellableSeats = 0;
  let totalPhysicalSeats = 0;
  let activeSeats = 0;
  let blockedSeats = 0;
  let accessibleSeats = 0;
  let nonSellableSeats = 0;

  const categoryAgg = new Map<
    string,
    {
      categoryId: string;
      code: string;
      name: string;
      colorHex: string | null;
      sellableCount: number;
      totalCount: number;
      accessibleCount: number;
    }
  >();

  for (const section of sections) {
    const code = section.sectionCode.trim().toUpperCase();
    if (!code) {
      errors.push({
        severity: 'error',
        code: 'EMPTY_SECTION_CODE',
        message: `Section "${section.name}" requires a section code.`,
        targetType: 'section',
        targetId: section.id,
      });
    } else if (seenSectionCodes.has(code)) {
      errors.push({
        severity: 'error',
        code: 'DUPLICATE_SECTION_CODE',
        message: `Duplicate section code "${code}".`,
        targetType: 'section',
        targetId: section.id,
      });
    }
    seenSectionCodes.add(code);

    const seenRowLabels = new Set<string>();

    for (const row of section.rows) {
      const rLabel = row.rowLabel.trim().toUpperCase();
      if (!rLabel) {
        errors.push({
          severity: 'error',
          code: 'EMPTY_ROW_LABEL',
          message: `A row inside "${section.name}" is missing a row label.`,
          targetType: 'row',
          targetId: row.id,
        });
      } else if (seenRowLabels.has(rLabel)) {
        errors.push({
          severity: 'error',
          code: 'DUPLICATE_ROW_LABEL',
          message: `Duplicate row label "${rLabel}" inside "${section.name}".`,
          targetType: 'row',
          targetId: row.id,
        });
      }
      seenRowLabels.add(rLabel);

      for (const seat of row.seats) {
        const sLabel = seat.seatLabel.trim().toUpperCase();
        if (!sLabel) {
          errors.push({
            severity: 'error',
            code: 'EMPTY_SEAT_LABEL',
            message: `Seat #${seat.seatNumber} in row "${row.rowLabel}" needs a label.`,
            targetType: 'seat',
            targetId: seat.id,
          });
        } else if (seenSeatLabels.has(sLabel)) {
          errors.push({
            severity: 'error',
            code: 'DUPLICATE_SEAT_LABEL',
            message: `Seat label "${sLabel}" is duplicated across the layout.`,
            targetType: 'seat',
            targetId: seat.id,
          });
        }
        seenSeatLabels.add(sLabel);

        const cat = catMap.get(seat.categoryId);
        if (!cat) {
          errors.push({
            severity: 'error',
            code: 'INVALID_SEAT_CATEGORY',
            message: `Seat "${seat.seatLabel}" has an unknown category.`,
            targetType: 'seat',
            targetId: seat.id,
          });
        }

        if (seat.status !== 'REMOVED') {
          totalPhysicalSeats += 1;
          const sellable = seat.status === 'ACTIVE' && seat.isSellable && (cat?.isSellable ?? true);
          if (seat.status === 'ACTIVE') activeSeats += 1;
          if (seat.status === 'BLOCKED') blockedSeats += 1;
          if (seat.isAccessible) accessibleSeats += 1;
          if (sellable) totalSellableSeats += 1;
          else nonSellableSeats += 1;

          if (cat) {
            const agg = categoryAgg.get(cat.id) ?? {
              categoryId: cat.id,
              code: cat.code,
              name: cat.name,
              colorHex: cat.colorHex,
              sellableCount: 0,
              totalCount: 0,
              accessibleCount: 0,
            };
            agg.totalCount += 1;
            if (sellable) agg.sellableCount += 1;
            if (seat.isAccessible) agg.accessibleCount += 1;
            categoryAgg.set(cat.id, agg);
          }

          placedSeats.push({
            id: seat.id,
            label: seat.seatLabel,
            x: seat.xPosition,
            y: seat.yPosition,
            sellable,
          });
        }
      }
    }
  }

  for (let i = 0; i < placedSeats.length; i += 1) {
    const a = placedSeats[i]!;
    for (let j = i + 1; j < placedSeats.length; j += 1) {
      const b = placedSeats[j]!;
      if (Math.abs(a.x - b.x) < 1.1 && Math.abs(a.y - b.y) < 1.1) {
        errors.push({
          severity: 'error',
          code: 'OVERLAPPING_SEATS',
          message: `Seats "${a.label}" and "${b.label}" overlap.`,
          targetType: 'seat',
          targetId: b.id,
        });
      }
    }
  }

  for (const el of elements) {
    if (!OBSTRUCTING_TYPES.has(el.elementType)) continue;
    for (const s of placedSeats) {
      if (!s.sellable) continue;
      if (
        s.x + 0.6 > el.xPosition &&
        s.x - 0.6 < el.xPosition + el.width &&
        s.y + 0.6 > el.yPosition &&
        s.y - 0.6 < el.yPosition + el.height
      ) {
        errors.push({
          severity: 'error',
          code: 'AISLE_SEAT_OVERLAP',
          message: `${el.elementType} "${el.label}" overlaps seat "${s.label}".`,
          targetType: 'element',
          targetId: el.id,
        });
      }
    }
  }

  if (totalSellableSeats === 0) {
    errors.push({
      severity: 'error',
      code: 'LAYOUT_NO_SELLABLE_SEATS',
      message: 'Layout must contain at least one active sellable seat.',
      targetType: 'layout',
    });
  }

  const capacitySummary: LayoutCapacitySummaryDto = {
    totalSellableSeats,
    totalPhysicalSeats,
    activeSeats,
    blockedSeats,
    accessibleSeats,
    nonSellableSeats,
    aisleAndElementCount: elements.length,
    byCategory: Array.from(categoryAgg.values()),
  };

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    capacitySummary,
  };
}
