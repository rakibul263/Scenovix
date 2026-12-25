'use client';

import {
  type CustomerSeatVisualState,
  formatMoney,
  type ShowtimeInventorySeatDto,
} from '@scenovix/shared';
import { memo } from 'react';

interface SeatNodeProps {
  seat: ShowtimeInventorySeatDto;
  visualState: CustomerSeatVisualState;
  isInspected: boolean;
  onToggleSeat: (seatId: string) => void;
  onInspectSeat: (seatId: string) => void;
}

const STATE_STYLES: Record<
  CustomerSeatVisualState,
  {
    fill: string;
    stroke: string;
    textFill: string;
    strokeDasharray?: string;
    cursor: string;
  }
> = {
  AVAILABLE: {
    fill: '#18181b',
    stroke: '#71717a',
    textFill: '#f4f4f5',
    cursor: 'pointer',
  },
  SELECTED: {
    fill: '#e11d48',
    stroke: '#fda4af',
    textFill: '#ffffff',
    cursor: 'pointer',
  },
  HELD_BY_CURRENT_CUSTOMER: {
    fill: '#059669',
    stroke: '#6ee7b7',
    textFill: '#ffffff',
    cursor: 'pointer',
  },
  HELD_BY_OTHER_CUSTOMER: {
    fill: '#451a03',
    stroke: '#d97706',
    textFill: '#fcd34d',
    cursor: 'not-allowed',
  },
  SOLD: {
    fill: '#27272a',
    stroke: '#3f3f46',
    textFill: '#71717a',
    cursor: 'not-allowed',
  },
  BLOCKED: {
    fill: '#09090b',
    stroke: '#52525b',
    textFill: '#52525b',
    strokeDasharray: '0.45 0.35',
    cursor: 'not-allowed',
  },
  UNAVAILABLE: {
    fill: '#09090b',
    stroke: '#3f3f46',
    textFill: '#52525b',
    strokeDasharray: '0.45 0.35',
    cursor: 'not-allowed',
  },
};

function describeSeatStatus(state: CustomerSeatVisualState): string {
  switch (state) {
    case 'SELECTED':
      return 'Selected';
    case 'HELD_BY_CURRENT_CUSTOMER':
      return 'Your temporary hold';
    case 'HELD_BY_OTHER_CUSTOMER':
      return 'Held by another guest';
    case 'SOLD':
      return 'Sold';
    case 'BLOCKED':
      return 'Blocked';
    case 'UNAVAILABLE':
      return 'Unavailable';
    default:
      return 'Available';
  }
}

export const SeatNode = memo(function SeatNode({
  seat,
  visualState,
  isInspected,
  onToggleSeat,
  onInspectSeat,
}: SeatNodeProps) {
  const style = STATE_STYLES[visualState];
  const interactive = visualState === 'AVAILABLE' || visualState === 'SELECTED';
  const inspectable = interactive || visualState === 'HELD_BY_CURRENT_CUSTOMER';
  const size = 2.7;
  const half = size / 2;

  const ariaLabel = `Seat ${seat.seatLabel}, Section ${seat.sectionName}, Row ${seat.rowLabel}, ${seat.categoryName}, ${formatMoney(seat.price, seat.currency)}, ${describeSeatStatus(visualState)}${seat.isAccessible ? ', Accessible seating' : ''}`;

  function handleActivate() {
    onInspectSeat(seat.seatId);
    if (interactive) {
      onToggleSeat(seat.seatId);
    }
  }

  return (
    <g
      role="button"
      tabIndex={inspectable ? 0 : -1}
      aria-label={ariaLabel}
      aria-pressed={visualState === 'SELECTED'}
      aria-disabled={!interactive && visualState !== 'HELD_BY_CURRENT_CUSTOMER'}
      data-seat-id={seat.seatId}
      data-seat-label={seat.seatLabel}
      data-seat-state={visualState}
      transform={`translate(${seat.xPosition}, ${seat.yPosition}) rotate(${seat.rotation || 0})`}
      style={{ cursor: style.cursor }}
      className="outline-none focus-visible:opacity-100"
      onClick={(e) => {
        e.stopPropagation();
        handleActivate();
      }}
      onMouseEnter={() => onInspectSeat(seat.seatId)}
      onFocus={() => onInspectSeat(seat.seatId)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          handleActivate();
        }
      }}
    >
      {/* Inspected / Keyboard focus halo */}
      {isInspected ? (
        <rect
          x={-half - 0.35}
          y={-half - 0.35}
          width={size + 0.7}
          height={size + 0.7}
          rx={0.7}
          fill="none"
          stroke="#f8fafc"
          strokeWidth={0.22}
          opacity={0.9}
        />
      ) : null}

      {/* Touch-friendly invisible hit pad */}
      <rect
        x={-half - 0.35}
        y={-half - 0.35}
        width={size + 0.7}
        height={size + 0.7}
        fill="transparent"
      />

      {/* Seat base */}
      <rect
        x={-half}
        y={-half}
        width={size}
        height={size}
        rx={0.55}
        fill={style.fill}
        stroke={style.stroke}
        strokeDasharray={style.strokeDasharray}
        strokeWidth={
          visualState === 'SELECTED' || visualState === 'HELD_BY_CURRENT_CUSTOMER' ? 0.28 : 0.2
        }
      />

      {/* Category color top bar on available seats */}
      {visualState === 'AVAILABLE' ? (
        <rect
          x={-half + 0.35}
          y={-half + 0.22}
          width={size - 0.7}
          height={0.34}
          rx={0.15}
          fill={seat.categoryColorHex || '#64748b'}
        />
      ) : null}

      {/* Non-color state glyphs */}
      {visualState === 'SELECTED' ? (
        <path
          d="M -0.65 0.1 L -0.15 0.6 L 0.75 -0.45"
          fill="none"
          stroke="#ffffff"
          strokeWidth={0.32}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : visualState === 'HELD_BY_CURRENT_CUSTOMER' ? (
        <circle cx={0} cy={0} r={0.55} fill="#d1fae5" />
      ) : visualState === 'HELD_BY_OTHER_CUSTOMER' ? (
        <circle cx={0} cy={0} r={0.4} fill="none" stroke="#fcd34d" strokeWidth={0.22} />
      ) : visualState === 'SOLD' ? (
        <line x1={-0.75} y1={0.75} x2={0.75} y2={-0.75} stroke="#71717a" strokeWidth={0.22} />
      ) : visualState === 'BLOCKED' || visualState === 'UNAVAILABLE' ? (
        <line x1={-0.6} y1={-0.6} x2={0.6} y2={0.6} stroke="#52525b" strokeWidth={0.2} />
      ) : (
        <text
          x={0}
          y={0.42}
          textAnchor="middle"
          fontSize={0.95}
          fontWeight={600}
          fill={style.textFill}
          pointerEvents="none"
        >
          {seat.seatNumber}
        </text>
      )}

      {/* Accessible badge dot */}
      {seat.isAccessible ? (
        <circle
          cx={half - 0.15}
          cy={-half + 0.15}
          r={0.38}
          fill="#0ea5e9"
          stroke="#09090b"
          strokeWidth={0.12}
        />
      ) : null}
    </g>
  );
});
