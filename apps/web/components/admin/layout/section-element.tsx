'use client';

import type {
  LayoutRowDto,
  LayoutSeatDto,
  LayoutSectionDto,
  SeatCategoryDto,
} from '@scenovix/shared';
import * as React from 'react';

import { RowElement } from './row-element';

interface SectionElementProps {
  section: LayoutSectionDto;
  categoryMap: Map<string, SeatCategoryDto>;
  selectedSectionId: string | null;
  selectedRowId: string | null;
  selectedSeatId: string | null;
  readOnly?: boolean;
  onSelectSection: (section: LayoutSectionDto) => void;
  onSelectRow: (row: LayoutRowDto, sectionId: string) => void;
  onSelectSeat: (seat: LayoutSeatDto) => void;
}

export const SectionElement = React.memo(function SectionElement({
  section,
  categoryMap,
  selectedSectionId,
  selectedRowId,
  selectedSeatId,
  readOnly,
  onSelectSection,
  onSelectRow,
  onSelectSeat,
}: SectionElementProps) {
  const isSectionSelected = selectedSectionId === section.id;

  return (
    <g data-section-id={section.id} data-section-code={section.sectionCode}>
      <rect
        x={section.xPosition}
        y={section.yPosition}
        width={section.width}
        height={section.height}
        rx={1.5}
        fill="#18181b"
        fillOpacity={0.55}
        stroke={isSectionSelected ? '#facc15' : '#3f3f46'}
        strokeWidth={isSectionSelected ? 0.45 : 0.2}
        strokeDasharray="1.2 0.8"
        onClick={(e) => {
          if (readOnly) return;
          e.stopPropagation();
          onSelectSection(section);
        }}
        className={readOnly ? undefined : 'cursor-pointer'}
      />

      {/* Section Header Label */}
      <g
        transform={`translate(${section.xPosition + 1.2}, ${section.yPosition - 1.0})`}
        role={readOnly ? undefined : 'button'}
        tabIndex={readOnly ? undefined : 0}
        aria-label={readOnly ? undefined : `Select section ${section.name}`}
        onClick={(e) => {
          if (readOnly) return;
          e.stopPropagation();
          onSelectSection(section);
        }}
        onKeyDown={(e) => {
          if (readOnly) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            onSelectSection(section);
          }
        }}
        className={readOnly ? undefined : 'cursor-pointer'}
      >
        <rect
          x={0}
          y={-1.4}
          width={Math.max(10, section.name.length * 0.9 + 5)}
          height={2.2}
          rx={0.5}
          fill={isSectionSelected ? '#facc15' : '#27272a'}
        />
        <text
          x={1.0}
          y={0.1}
          fontSize={1.15}
          fontWeight={700}
          fill={isSectionSelected ? '#09090b' : '#f4f4f5'}
          className="pointer-events-none select-none"
        >
          {section.sectionCode} · {section.name}
        </text>
      </g>

      {section.rows.map((row) => (
        <RowElement
          key={row.id}
          row={row}
          categoryMap={categoryMap}
          selectedRowId={selectedRowId}
          selectedSeatId={selectedSeatId}
          readOnly={readOnly}
          onSelectRow={(r) => onSelectRow(r, section.id)}
          onSelectSeat={onSelectSeat}
        />
      ))}
    </g>
  );
});
