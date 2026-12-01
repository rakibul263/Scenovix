'use client';

import type { CustomerSeatVisualState, ShowtimeSeatMapSectionDto } from '@scenovix/shared';

import { SeatRow } from './seat-row';

export function SeatMapSection({
  section,
  seatStateById,
  inspectedSeatId,
  onToggleSeat,
  onInspectSeat,
}: {
  section: ShowtimeSeatMapSectionDto;
  seatStateById: Map<string, CustomerSeatVisualState>;
  inspectedSeatId: string | null;
  onToggleSeat: (seatId: string) => void;
  onInspectSeat: (seatId: string) => void;
}) {
  return (
    <g data-section-id={section.id} data-section-code={section.sectionCode}>
      <rect
        x={section.xPosition}
        y={section.yPosition}
        width={section.width}
        height={section.height}
        rx={1.5}
        fill="#18181b"
        fillOpacity={0.35}
        stroke="#27272a"
        strokeWidth={0.25}
      />

      <text
        x={section.xPosition + 1.4}
        y={section.yPosition + 2.1}
        fontSize={1.4}
        fontWeight={700}
        letterSpacing={0.08}
        fill="#71717a"
        pointerEvents="none"
      >
        {section.name.toUpperCase()}
      </text>

      {section.rows.map((row) => (
        <SeatRow
          key={row.id}
          row={row}
          seatStateById={seatStateById}
          inspectedSeatId={inspectedSeatId}
          onToggleSeat={onToggleSeat}
          onInspectSeat={onInspectSeat}
        />
      ))}
    </g>
  );
}
