'use client';

import type { LayoutSeatDto } from '@scenovix/shared';
import * as React from 'react';

interface SeatElementProps {
  seat: LayoutSeatDto;
  colorHex: string;
  selected: boolean;
  onSelect: (seat: LayoutSeatDto) => void;
}

export const SeatElement = React.memo(function SeatElement({
  seat,
  colorHex,
  selected,
  onSelect,
}: SeatElementProps) {
  const isBlocked = seat.status === 'BLOCKED';
  const isRemoved = seat.status === 'REMOVED';
  const fill = isRemoved ? '#27272a' : isBlocked ? '#3f3f46' : colorHex;
  const opacity = isRemoved ? 0.35 : isBlocked ? 0.6 : 1;

  const handleKeyDown = (e: React.KeyboardEvent<SVGGElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      onSelect(seat);
    }
  };

  return (
    <g
      transform={`translate(${seat.xPosition}, ${seat.yPosition}) rotate(${seat.rotation})`}
      role="button"
      tabIndex={0}
      aria-label={`Seat ${seat.seatLabel}${seat.isAccessible ? ', accessible' : ''}${
        !seat.isSellable ? ', non-sellable' : ''
      }`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(seat);
      }}
      onKeyDown={handleKeyDown}
      className="cursor-pointer outline-none"
      data-seat-id={seat.id}
      data-seat-label={seat.seatLabel}
    >
      <rect
        x={-1.15}
        y={-1.15}
        width={2.3}
        height={2.3}
        rx={0.45}
        fill={fill}
        fillOpacity={opacity}
        stroke={selected ? '#facc15' : seat.isSellable ? '#e4e4e7' : '#a1a1aa'}
        strokeWidth={selected ? 0.35 : 0.14}
        strokeDasharray={!seat.isSellable ? '0.4 0.3' : undefined}
      />
      {/* Seat backrest bar */}
      <rect
        x={-0.9}
        y={-1.02}
        width={1.8}
        height={0.34}
        rx={0.15}
        fill="#ffffff"
        fillOpacity={0.28}
      />
      <text
        x={0}
        y={0.42}
        textAnchor="middle"
        fontSize={0.78}
        fontWeight={600}
        fill="#ffffff"
        className="pointer-events-none select-none"
      >
        {seat.seatLabel.length > 5 ? seat.seatNumber : seat.seatLabel}
      </text>
      {seat.isAccessible ? (
        <circle cx={0.85} cy={-0.85} r={0.32} fill="#10b981" stroke="#09090b" strokeWidth={0.1} />
      ) : null}
    </g>
  );
});
