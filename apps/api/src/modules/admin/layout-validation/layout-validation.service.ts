import { Injectable } from '@nestjs/common';
import type {
  LayoutCapacitySummaryDto,
  LayoutNonSeatElementDto,
  LayoutSectionDto,
  LayoutValidationIssueDto,
  LayoutValidationResultDto,
  SeatCategoryDto,
} from '@scenovix/shared';

const SEAT_COLLISION_DISTANCE = 1.1;
const SEAT_HALF_EXTENT = 0.6;
const OBSTRUCTING_ELEMENT_TYPES = new Set(['AISLE', 'WALKWAY', 'STAIRS', 'EXIT']);

@Injectable()
export class LayoutValidationService {
  validateLayout(input: {
    sections: LayoutSectionDto[];
    elements: LayoutNonSeatElementDto[];
    categories: SeatCategoryDto[];
  }): LayoutValidationResultDto {
    const errors: LayoutValidationIssueDto[] = [];
    const warnings: LayoutValidationIssueDto[] = [];

    const categoryMap = new Map(input.categories.map((cat) => [cat.id, cat]));

    if (input.sections.length === 0) {
      errors.push({
        severity: 'error',
        code: 'LAYOUT_NO_SECTIONS',
        message: 'Layout must contain at least one seating section before publishing.',
        targetType: 'layout',
      });
    }

    const seenSectionIds = new Set<string>();
    const seenSectionCodes = new Set<string>();
    const seenSectionOrders = new Set<number>();
    const seenRowIds = new Set<string>();
    const seenSeatIds = new Set<string>();
    const seenSeatLabels = new Set<string>();
    const allSeatLabels = new Set<string>();
    const activePlacedSeats: Array<{
      id: string;
      seatLabel: string;
      x: number;
      y: number;
      isSellable: boolean;
    }> = [];

    for (const section of input.sections) {
      for (const row of section.rows) {
        for (const seat of row.seats) {
          if (seat.seatLabel.trim()) {
            allSeatLabels.add(seat.seatLabel.trim().toUpperCase());
          }
        }
      }
    }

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

    for (const section of input.sections) {
      if (seenSectionIds.has(section.id)) {
        errors.push({
          severity: 'error',
          code: 'DUPLICATE_SECTION_ID',
          message: `Duplicate section identifier detected for "${section.name}".`,
          targetType: 'section',
          targetId: section.id,
        });
      }
      seenSectionIds.add(section.id);

      const normCode = section.sectionCode.trim().toUpperCase();
      if (!normCode) {
        errors.push({
          severity: 'error',
          code: 'EMPTY_SECTION_CODE',
          message: `Section "${section.name}" must have a section code.`,
          targetType: 'section',
          targetId: section.id,
        });
      } else if (seenSectionCodes.has(normCode)) {
        errors.push({
          severity: 'error',
          code: 'DUPLICATE_SECTION_CODE',
          message: `Section code "${normCode}" is duplicated in this layout.`,
          targetType: 'section',
          targetId: section.id,
        });
      }
      seenSectionCodes.add(normCode);

      if (seenSectionOrders.has(section.displayOrder)) {
        errors.push({
          severity: 'error',
          code: 'DUPLICATE_SECTION_ORDER',
          message: `Display order ${section.displayOrder} is duplicated across sections.`,
          targetType: 'section',
          targetId: section.id,
        });
      }
      seenSectionOrders.add(section.displayOrder);

      if (
        !Number.isFinite(section.xPosition) ||
        !Number.isFinite(section.yPosition) ||
        section.xPosition < 0 ||
        section.yPosition < 0 ||
        !Number.isFinite(section.width) ||
        !Number.isFinite(section.height) ||
        section.width <= 0 ||
        section.height <= 0
      ) {
        errors.push({
          severity: 'error',
          code: 'INVALID_SECTION_BOUNDS',
          message: `Section "${section.name}" has invalid coordinates or non-positive dimensions.`,
          targetType: 'section',
          targetId: section.id,
        });
      }

      if (section.rows.length === 0) {
        warnings.push({
          severity: 'warning',
          code: 'EMPTY_SECTION',
          message: `Section "${section.name}" currently has no rows.`,
          targetType: 'section',
          targetId: section.id,
        });
      }

      const seenRowLabelsInSection = new Set<string>();
      const seenRowOrdersInSection = new Set<number>();

      for (const row of section.rows) {
        if (seenRowIds.has(row.id)) {
          errors.push({
            severity: 'error',
            code: 'DUPLICATE_ROW_ID',
            message: `Duplicate row identifier detected on row "${row.rowLabel}".`,
            targetType: 'row',
            targetId: row.id,
          });
        }
        seenRowIds.add(row.id);

        if (row.sectionId !== section.id) {
          errors.push({
            severity: 'error',
            code: 'ROW_SECTION_MISMATCH',
            message: `Row "${row.rowLabel}" references a mismatched section ID.`,
            targetType: 'row',
            targetId: row.id,
          });
        }

        const normRowLabel = row.rowLabel.trim().toUpperCase();
        if (!normRowLabel) {
          errors.push({
            severity: 'error',
            code: 'EMPTY_ROW_LABEL',
            message: `A row inside section "${section.name}" is missing its row label.`,
            targetType: 'row',
            targetId: row.id,
          });
        } else if (seenRowLabelsInSection.has(normRowLabel)) {
          errors.push({
            severity: 'error',
            code: 'DUPLICATE_ROW_LABEL',
            message: `Row label "${normRowLabel}" is duplicated inside section "${section.name}".`,
            targetType: 'row',
            targetId: row.id,
          });
        }
        seenRowLabelsInSection.add(normRowLabel);

        if (seenRowOrdersInSection.has(row.rowOrder)) {
          errors.push({
            severity: 'error',
            code: 'DUPLICATE_ROW_ORDER',
            message: `Row order ${row.rowOrder} is duplicated inside section "${section.name}".`,
            targetType: 'row',
            targetId: row.id,
          });
        }
        seenRowOrdersInSection.add(row.rowOrder);

        if (row.seats.length === 0) {
          warnings.push({
            severity: 'warning',
            code: 'EMPTY_ROW',
            message: `Row "${row.rowLabel}" in section "${section.name}" contains 0 seats.`,
            targetType: 'row',
            targetId: row.id,
          });
        }

        const seenSeatNumbersInRow = new Set<number>();

        for (const seat of row.seats) {
          if (seenSeatIds.has(seat.id)) {
            errors.push({
              severity: 'error',
              code: 'DUPLICATE_SEAT_ID',
              message: `Duplicate seat ID detected for seat "${seat.seatLabel}".`,
              targetType: 'seat',
              targetId: seat.id,
            });
          }
          seenSeatIds.add(seat.id);

          if (seat.rowId !== row.id || seat.sectionId !== section.id) {
            errors.push({
              severity: 'error',
              code: 'SEAT_HIERARCHY_MISMATCH',
              message: `Seat "${seat.seatLabel}" does not match its parent row/section references.`,
              targetType: 'seat',
              targetId: seat.id,
            });
          }

          if (!Number.isInteger(seat.seatNumber) || seat.seatNumber < 1) {
            errors.push({
              severity: 'error',
              code: 'INVALID_SEAT_NUMBER',
              message: `Seat "${seat.seatLabel}" must have a positive seat number.`,
              targetType: 'seat',
              targetId: seat.id,
            });
          } else if (seenSeatNumbersInRow.has(seat.seatNumber)) {
            errors.push({
              severity: 'error',
              code: 'DUPLICATE_SEAT_NUMBER',
              message: `Seat number ${seat.seatNumber} is duplicated in row "${row.rowLabel}".`,
              targetType: 'seat',
              targetId: seat.id,
            });
          }
          seenSeatNumbersInRow.add(seat.seatNumber);

          const normSeatLabel = seat.seatLabel.trim().toUpperCase();
          if (!normSeatLabel) {
            errors.push({
              severity: 'error',
              code: 'EMPTY_SEAT_LABEL',
              message: `Seat #${seat.seatNumber} in row "${row.rowLabel}" is missing a seat label.`,
              targetType: 'seat',
              targetId: seat.id,
            });
          } else if (seenSeatLabels.has(normSeatLabel)) {
            errors.push({
              severity: 'error',
              code: 'DUPLICATE_SEAT_LABEL',
              message: `Seat label "${normSeatLabel}" must be unique across the entire layout.`,
              targetType: 'seat',
              targetId: seat.id,
            });
          }
          seenSeatLabels.add(normSeatLabel);

          if (
            !Number.isFinite(seat.xPosition) ||
            !Number.isFinite(seat.yPosition) ||
            seat.xPosition < 0 ||
            seat.yPosition < 0
          ) {
            errors.push({
              severity: 'error',
              code: 'INVALID_SEAT_COORDINATES',
              message: `Seat "${seat.seatLabel}" has invalid coordinates (${seat.xPosition}, ${seat.yPosition}).`,
              targetType: 'seat',
              targetId: seat.id,
            });
          }

          if (!Number.isFinite(seat.rotation) || seat.rotation < -360 || seat.rotation > 360) {
            errors.push({
              severity: 'error',
              code: 'INVALID_SEAT_ROTATION',
              message: `Seat "${seat.seatLabel}" rotation must be between -360 and 360 degrees.`,
              targetType: 'seat',
              targetId: seat.id,
            });
          }

          const category = categoryMap.get(seat.categoryId);
          if (!category) {
            errors.push({
              severity: 'error',
              code: 'INVALID_SEAT_CATEGORY',
              message: `Seat "${seat.seatLabel}" references a seat category that does not exist.`,
              targetType: 'seat',
              targetId: seat.id,
            });
          } else if (!category.isActive) {
            errors.push({
              severity: 'error',
              code: 'INACTIVE_SEAT_CATEGORY',
              message: `Seat "${seat.seatLabel}" uses inactive category "${category.name}".`,
              targetType: 'seat',
              targetId: seat.id,
            });
          }

          if (seat.companionSeatLabel?.trim()) {
            const companionNorm = seat.companionSeatLabel.trim().toUpperCase();
            if (!allSeatLabels.has(companionNorm)) {
              warnings.push({
                severity: 'warning',
                code: 'MISSING_COMPANION_SEAT',
                message: `Accessible seat "${seat.seatLabel}" references companion seat "${seat.companionSeatLabel}", which was not found in the layout.`,
                targetType: 'seat',
                targetId: seat.id,
              });
            }
          }

          if (seat.status !== 'REMOVED') {
            totalPhysicalSeats += 1;
            const categorySellable = category ? category.isSellable : true;
            const sellable = seat.status === 'ACTIVE' && seat.isSellable && categorySellable;

            if (seat.status === 'ACTIVE') {
              activeSeats += 1;
            } else if (seat.status === 'BLOCKED') {
              blockedSeats += 1;
            }

            if (seat.isAccessible) {
              accessibleSeats += 1;
            }

            if (sellable) {
              totalSellableSeats += 1;
            } else {
              nonSellableSeats += 1;
            }

            if (category) {
              const agg = categoryAgg.get(category.id) ?? {
                categoryId: category.id,
                code: category.code,
                name: category.name,
                colorHex: category.colorHex,
                sellableCount: 0,
                totalCount: 0,
                accessibleCount: 0,
              };
              agg.totalCount += 1;
              if (sellable) {
                agg.sellableCount += 1;
              }
              if (seat.isAccessible) {
                agg.accessibleCount += 1;
              }
              categoryAgg.set(category.id, agg);
            }

            activePlacedSeats.push({
              id: seat.id,
              seatLabel: seat.seatLabel,
              x: seat.xPosition,
              y: seat.yPosition,
              isSellable: sellable,
            });
          }
        }
      }
    }

    // Check pairwise overlapping seats
    for (let i = 0; i < activePlacedSeats.length; i += 1) {
      const a = activePlacedSeats[i]!;
      for (let j = i + 1; j < activePlacedSeats.length; j += 1) {
        const b = activePlacedSeats[j]!;
        if (
          Math.abs(a.x - b.x) < SEAT_COLLISION_DISTANCE &&
          Math.abs(a.y - b.y) < SEAT_COLLISION_DISTANCE
        ) {
          errors.push({
            severity: 'error',
            code: 'OVERLAPPING_SEATS',
            message: `Seat "${a.seatLabel}" and seat "${b.seatLabel}" overlap at (${a.x.toFixed(1)}, ${a.y.toFixed(1)}).`,
            targetType: 'seat',
            targetId: b.id,
          });
        }
      }
    }

    // Check element validity and aisle/walkway overlap with sellable seats
    const seenElementIds = new Set<string>();
    for (const el of input.elements) {
      if (seenElementIds.has(el.id)) {
        errors.push({
          severity: 'error',
          code: 'DUPLICATE_ELEMENT_ID',
          message: `Duplicate non-seat layout element identifier for "${el.label}".`,
          targetType: 'element',
          targetId: el.id,
        });
      }
      seenElementIds.add(el.id);

      if (
        !Number.isFinite(el.xPosition) ||
        !Number.isFinite(el.yPosition) ||
        el.xPosition < 0 ||
        el.yPosition < 0 ||
        !Number.isFinite(el.width) ||
        !Number.isFinite(el.height) ||
        el.width <= 0 ||
        el.height <= 0
      ) {
        errors.push({
          severity: 'error',
          code: 'INVALID_ELEMENT_BOUNDS',
          message: `Layout element "${el.label}" has invalid coordinates or dimensions.`,
          targetType: 'element',
          targetId: el.id,
        });
        continue;
      }

      if (OBSTRUCTING_ELEMENT_TYPES.has(el.elementType)) {
        for (const seat of activePlacedSeats) {
          if (!seat.isSellable) {
            continue;
          }
          const overlapsX =
            seat.x + SEAT_HALF_EXTENT > el.xPosition &&
            seat.x - SEAT_HALF_EXTENT < el.xPosition + el.width;
          const overlapsY =
            seat.y + SEAT_HALF_EXTENT > el.yPosition &&
            seat.y - SEAT_HALF_EXTENT < el.yPosition + el.height;

          if (overlapsX && overlapsY) {
            errors.push({
              severity: 'error',
              code: 'AISLE_SEAT_OVERLAP',
              message: `${el.elementType} "${el.label}" overlaps sellable seat "${seat.seatLabel}".`,
              targetType: 'element',
              targetId: el.id,
            });
          }
        }
      }
    }

    if (totalSellableSeats === 0) {
      errors.push({
        severity: 'error',
        code: 'LAYOUT_NO_SELLABLE_SEATS',
        message: 'A publishable screen layout must contain at least one active sellable seat.',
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
      aisleAndElementCount: input.elements.length,
      byCategory: Array.from(categoryAgg.values()),
    };

    return {
      valid: errors.length === 0,
      errors,
      warnings,
      capacitySummary,
    };
  }
}
