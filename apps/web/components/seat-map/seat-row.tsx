'use client';

import type { CustomerSeatVisualState, ShowtimeSeatMapSectionDto } from '@scenovix/shared';

import { SeatNode } from './seat-node';

export function SeatRow({
  row,
  seatStateById,
  inspectedSeatId,
  onToggleSeat,
  onInspectSeat,
}: {
  row: ShowtimeSeatMapSectionDto['rows'][number];
  seatStateById: Map<string, CustomerSeatVisualState>;
  inspectedSeatId: string | null;
  onToggleSeat: (seatId: string) => void;
  onInspectSeat: (seatId: string) => void;
}) {
  if (row.seats.length === 0) {
    return null;
  }

  const minX = Math.min(...row.seats.map((s) => s.xPosition));
  const maxX = Math.max(...row.seats.map((s) => s.xPosition));
  const avgY = row.seats.reduce((acc, s) => acc + s.yPosition, 0) / row.seats.length;

  return (
    <g data-row-id={row.id} data-row-label={row.rowLabel}>
      {/* Left row label */}
      <text
        x={minX - 2.6}
        y={avgY + 0.4}
        textAnchor="end"
        fontSize={1.35}
        fontWeight={700}
        fill="#a1a1aa"
        pointerEvents="none"
      >
        {row.rowLabel}
      </text>

      {row.seats.map((seat) => (
        <SeatNode
          key={seat.seatId}
          seat={seat}
          visualState={seatStateById.get(seat.seatId) ?? 'AVAILABLE'}
          isInspected={inspectedSeatId === seat.seatId}
          onToggleSeat={onToggleSeat}
          onInspectSeat={onInspectSeat}
        />
      ))}

      {/* Right row label for wide sections */}
      {row.seats.length >= 4 ? (
        <text
          x={maxX + 2.6}
          y={avgY + 0.4}
          textAnchor="start"
          fontSize={1.35}
          fontWeight={700}
          fill="#a1a1aa"
          pointerEvents="none"
        >
          {row.rowLabel}
        </text>
      ) : null}
    </g>
  );
}
