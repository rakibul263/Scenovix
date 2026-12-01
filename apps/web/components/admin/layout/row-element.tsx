'use client';

import type { LayoutRowDto, LayoutSeatDto, SeatCategoryDto } from '@scenovix/shared';
import * as React from 'react';

import { SeatElement } from './seat-element';

interface RowElementProps {
  row: LayoutRowDto;
  categoryMap: Map<string, SeatCategoryDto>;
  selectedRowId: string | null;
  selectedSeatId: string | null;
  readOnly?: boolean;
  onSelectRow: (row: LayoutRowDto) => void;
  onSelectSeat: (seat: LayoutSeatDto) => void;
}

export const RowElement = React.memo(function RowElement({
  row,
  categoryMap,
  selectedRowId,
  selectedSeatId,
  readOnly,
  onSelectRow,
  onSelectSeat,
}: RowElementProps) {
  const isRowSelected = selectedRowId === row.id;
  const firstSeatX = row.seats[0]?.xPosition ?? row.xPosition;
  const labelY = row.seats[0]?.yPosition ?? row.yPosition;

  return (
    <g data-row-id={row.id} data-row-label={row.rowLabel}>
      <g
        transform={`translate(${Math.max(1.2, firstSeatX - 2.3)}, ${labelY})`}
        role={readOnly ? undefined : 'button'}
        tabIndex={readOnly ? undefined : 0}
        aria-label={`Row ${row.rowLabel}`}
        onClick={(e) => {
          e.stopPropagation();
          onSelectRow(row);
        }}
        onKeyDown={(e) => {
          if (!readOnly && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            e.stopPropagation();
            onSelectRow(row);
          }
        }}
        className={readOnly ? undefined : 'cursor-pointer outline-none'}
      >
        <rect
          x={-1.1}
          y={-0.9}
          width={2.0}
          height={1.8}
          rx={0.35}
          fill={isRowSelected ? '#facc15' : '#27272a'}
          stroke={isRowSelected ? '#fde047' : '#52525b'}
          strokeWidth={0.14}
        />
        <text
          x={-0.1}
          y={0.32}
          textAnchor="middle"
          fontSize={0.9}
          fontWeight={700}
          fill={isRowSelected ? '#09090b' : '#e4e4e7'}
          className="pointer-events-none select-none"
        >
          {row.rowLabel}
        </text>
      </g>

      {row.seats.map((seat) => {
        const category = categoryMap.get(seat.categoryId);
        return (
          <SeatElement
            key={seat.id}
            seat={seat}
            colorHex={category?.colorHex ?? '#64748b'}
            selected={selectedSeatId === seat.id}
            onSelect={onSelectSeat}
          />
        );
      })}
    </g>
  );
});
