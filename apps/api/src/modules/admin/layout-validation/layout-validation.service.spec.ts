import type { LayoutNonSeatElementDto, LayoutSectionDto, SeatCategoryDto } from '@scenovix/shared';

import { LayoutValidationService } from './layout-validation.service';

describe('LayoutValidationService', () => {
  const service = new LayoutValidationService();

  const stdCatId = '11111111-1111-4111-8111-111111111111';
  const vipCatId = '22222222-2222-4222-8222-222222222222';
  const accCatId = '33333333-3333-4333-8333-333333333333';
  const sec1Id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  const sec2Id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  const rowAId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
  const rowBId = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';

  const categories: SeatCategoryDto[] = [
    {
      id: stdCatId,
      code: 'STANDARD',
      name: 'Standard',
      categoryType: 'STANDARD',
      description: null,
      colorHex: '#64748b',
      basePriceMultiplier: '1.00',
      isAccessibleDefault: false,
      isSellable: true,
      isActive: true,
      displayOrder: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: vipCatId,
      code: 'VIP',
      name: 'VIP Lounge',
      categoryType: 'VIP',
      description: null,
      colorHex: '#d97706',
      basePriceMultiplier: '1.80',
      isAccessibleDefault: false,
      isSellable: true,
      isActive: true,
      displayOrder: 1,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: accCatId,
      code: 'WHEELCHAIR_BAY',
      name: 'Wheelchair Buffer',
      categoryType: 'ACCESSIBLE',
      description: null,
      colorHex: '#10b981',
      basePriceMultiplier: '1.00',
      isAccessibleDefault: true,
      isSellable: false,
      isActive: true,
      displayOrder: 2,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  it('validates multi-section uneven rows, excludes aisles & non-sellable bays from sellable capacity, and aggregates per category', () => {
    const sections: LayoutSectionDto[] = [
      {
        id: sec1Id,
        name: 'Orchestra',
        sectionCode: 'ORCH',
        sectionType: 'CENTER',
        customTypeLabel: null,
        displayOrder: 0,
        xPosition: 10,
        yPosition: 10,
        width: 40,
        height: 40,
        horizontalSpacing: 2,
        verticalSpacing: 3,
        metadata: null,
        rows: [
          {
            id: rowAId,
            sectionId: sec1Id,
            rowLabel: 'A',
            rowOrder: 0,
            xPosition: 12,
            yPosition: 15,
            elevationZ: 0,
            seatSpacing: 3,
            rowSpacing: 4,
            rowCurve: 0,
            alignment: 'CENTER',
            seats: [
              {
                id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
                stableSeatKey: null,
                sectionId: sec1Id,
                rowId: rowAId,
                seatNumber: 1,
                seatLabel: 'ORCH-A1',
                categoryId: stdCatId,
                xPosition: 15,
                yPosition: 15,
                zPosition: 0,
                rotation: 0,
                isAccessible: false,
                isSellable: true,
                accessibilityType: null,
                companionSeatLabel: null,
                accessibilityNotes: null,
                status: 'ACTIVE',
              },
              {
                id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
                stableSeatKey: null,
                sectionId: sec1Id,
                rowId: rowAId,
                seatNumber: 2,
                seatLabel: 'ORCH-A2',
                categoryId: stdCatId,
                xPosition: 18,
                yPosition: 15,
                zPosition: 0,
                rotation: 0,
                isAccessible: false,
                isSellable: true,
                accessibilityType: null,
                companionSeatLabel: null,
                accessibilityNotes: null,
                status: 'ACTIVE',
              },
              {
                id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc3',
                stableSeatKey: null,
                sectionId: sec1Id,
                rowId: rowAId,
                seatNumber: 3,
                seatLabel: 'ORCH-W1',
                categoryId: accCatId,
                xPosition: 22,
                yPosition: 15,
                zPosition: 0,
                rotation: 0,
                isAccessible: true,
                isSellable: false,
                accessibilityType: 'WHEELCHAIR_SPACE',
                companionSeatLabel: 'ORCH-A2',
                accessibilityNotes: null,
                status: 'ACTIVE',
              },
            ],
          },
        ],
      },
      {
        id: sec2Id,
        name: 'Sky Box',
        sectionCode: 'SKY',
        sectionType: 'CUSTOM',
        customTypeLabel: 'Sky Balcony',
        displayOrder: 1,
        xPosition: 60,
        yPosition: 10,
        width: 30,
        height: 40,
        horizontalSpacing: 2,
        verticalSpacing: 3,
        metadata: null,
        rows: [
          {
            id: rowBId,
            sectionId: sec2Id,
            rowLabel: 'B',
            rowOrder: 0,
            xPosition: 62,
            yPosition: 20,
            elevationZ: 1,
            seatSpacing: 4,
            rowSpacing: 4,
            rowCurve: 0,
            alignment: 'LEFT',
            seats: [
              {
                id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc4',
                stableSeatKey: null,
                sectionId: sec2Id,
                rowId: rowBId,
                seatNumber: 1,
                seatLabel: 'SKY-B1',
                categoryId: vipCatId,
                xPosition: 65,
                yPosition: 20,
                zPosition: 1,
                rotation: 0,
                isAccessible: false,
                isSellable: true,
                accessibilityType: null,
                companionSeatLabel: null,
                accessibilityNotes: null,
                status: 'ACTIVE',
              },
            ],
          },
        ],
      },
    ];

    const elements: LayoutNonSeatElementDto[] = [
      {
        id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
        elementType: 'AISLE',
        label: 'Main Aisle',
        orientation: 'VERTICAL',
        xPosition: 52,
        yPosition: 10,
        width: 5,
        height: 40,
        rotation: 0,
        metadata: null,
      },
    ];

    const result = service.validateLayout({ sections, elements, categories });

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.capacitySummary.totalSellableSeats).toBe(3);
    expect(result.capacitySummary.totalPhysicalSeats).toBe(4);
    expect(result.capacitySummary.nonSellableSeats).toBe(1);
    expect(result.capacitySummary.accessibleSeats).toBe(1);
    expect(result.capacitySummary.aisleAndElementCount).toBe(1);
  });

  it('rejects duplicate seat labels, overlapping seats, and aisle-seat overlap', () => {
    const sections: LayoutSectionDto[] = [
      {
        id: sec1Id,
        name: 'Main',
        sectionCode: 'M',
        sectionType: 'CENTER',
        customTypeLabel: null,
        displayOrder: 0,
        xPosition: 5,
        yPosition: 5,
        width: 50,
        height: 40,
        horizontalSpacing: 2,
        verticalSpacing: 2,
        metadata: null,
        rows: [
          {
            id: rowAId,
            sectionId: sec1Id,
            rowLabel: 'A',
            rowOrder: 0,
            xPosition: 10,
            yPosition: 10,
            elevationZ: 0,
            seatSpacing: 3,
            rowSpacing: 4,
            rowCurve: 0,
            alignment: 'CENTER',
            seats: [
              {
                id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc1',
                stableSeatKey: null,
                sectionId: sec1Id,
                rowId: rowAId,
                seatNumber: 1,
                seatLabel: 'DUP1',
                categoryId: stdCatId,
                xPosition: 15,
                yPosition: 15,
                zPosition: 0,
                rotation: 0,
                isAccessible: false,
                isSellable: true,
                accessibilityType: null,
                companionSeatLabel: null,
                accessibilityNotes: null,
                status: 'ACTIVE',
              },
              {
                id: 'cccccccc-cccc-4ccc-8ccc-ccccccccccc2',
                stableSeatKey: null,
                sectionId: sec1Id,
                rowId: rowAId,
                seatNumber: 2,
                seatLabel: 'DUP1',
                categoryId: stdCatId,
                xPosition: 15.2,
                yPosition: 15.2,
                zPosition: 0,
                rotation: 0,
                isAccessible: false,
                isSellable: true,
                accessibilityType: null,
                companionSeatLabel: null,
                accessibilityNotes: null,
                status: 'ACTIVE',
              },
            ],
          },
        ],
      },
    ];

    const elements: LayoutNonSeatElementDto[] = [
      {
        id: 'dddddddd-dddd-4ddd-8ddd-ddddddddddd1',
        elementType: 'AISLE',
        label: 'Blocking Aisle',
        orientation: 'VERTICAL',
        xPosition: 14,
        yPosition: 12,
        width: 3,
        height: 10,
        rotation: 0,
        metadata: null,
      },
    ];

    const result = service.validateLayout({ sections, elements, categories });

    expect(result.valid).toBe(false);
    const errorCodes = result.errors.map((e) => e.code);
    expect(errorCodes).toContain('DUPLICATE_SEAT_LABEL');
    expect(errorCodes).toContain('OVERLAPPING_SEATS');
    expect(errorCodes).toContain('AISLE_SEAT_OVERLAP');
  });
});
