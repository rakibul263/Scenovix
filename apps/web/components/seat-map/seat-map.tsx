'use client';

import {
  type CustomerSeatVisualState,
  formatMoney,
  type ShowtimeSeatMapElementDto,
  type ShowtimeSeatMapResponseDto,
} from '@scenovix/shared';
import { useMemo } from 'react';

import { SeatLegend } from './seat-legend';
import { type StageBounds } from './seat-map-adapter';
import { SeatMapSection } from './seat-map-section';
import { SeatMapViewport } from './seat-map-viewport';

function NonSeatLayoutElement({ element }: { element: ShowtimeSeatMapElementDto }) {
  const isAccessible = element.elementType === 'ACCESSIBLE_SPACE';
  const fill = isAccessible ? '#082f49' : '#18181b';
  const stroke = isAccessible ? '#0284c7' : '#3f3f46';

  return (
    <g
      data-element-id={element.id}
      data-element-type={element.elementType}
      transform={`translate(${element.xPosition}, ${element.yPosition}) rotate(${element.rotation || 0})`}
    >
      <rect
        x={0}
        y={0}
        width={element.width}
        height={element.height}
        rx={0.6}
        fill={fill}
        fillOpacity={0.5}
        stroke={stroke}
        strokeDasharray="0.7 0.45"
        strokeWidth={0.2}
      />
      <text
        x={element.width / 2}
        y={element.height / 2 + 0.35}
        textAnchor="middle"
        fontSize={1.05}
        fontWeight={600}
        fill={isAccessible ? '#7dd3fc' : '#71717a'}
        pointerEvents="none"
      >
        {element.label}
      </text>
    </g>
  );
}

export function SeatMap({
  seatMap,
  bounds,
  seatStateById,
  inspectedSeatId,
  onToggleSeat,
  onInspectSeat,
}: {
  seatMap: ShowtimeSeatMapResponseDto;
  bounds: StageBounds;
  seatStateById: Map<string, CustomerSeatVisualState>;
  inspectedSeatId: string | null;
  onToggleSeat: (seatId: string) => void;
  onInspectSeat: (seatId: string) => void;
}) {
  const screenSpan = useMemo(() => {
    const leftX = bounds.screenCenterX - bounds.screenWidthSpan / 2;
    const rightX = bounds.screenCenterX + bounds.screenWidthSpan / 2;
    const midX = bounds.screenCenterX;
    const topY = bounds.screenTopY;
    const curvePeakY = Math.max(bounds.minY + 0.5, topY - 2.1);
    const labelY = topY + 2.4;
    return { leftX, rightX, midX, topY, curvePeakY, labelY };
  }, [bounds]);

  const inspectedSeat = useMemo(() => {
    if (!inspectedSeatId) return null;
    for (const sec of seatMap.sections) {
      for (const row of sec.rows) {
        const found = row.seats.find((s) => s.seatId === inspectedSeatId);
        if (found) return found;
      }
    }
    return null;
  }, [inspectedSeatId, seatMap.sections]);

  const screenDimensionNote =
    seatMap.showtime.screenWidth && seatMap.showtime.screenHeight
      ? ` · ${seatMap.showtime.screenWidth.toFixed(1)}m × ${seatMap.showtime.screenHeight.toFixed(1)}m`
      : '';

  return (
    <div className="border-border/80 bg-card/60 relative overflow-hidden rounded-xl border shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
      <SeatMapViewport
        bounds={bounds}
        screenLabel={`${seatMap.showtime.screenName} (${seatMap.showtime.screenType})`}
      >
        <defs>
          <pattern id="customer-stage-grid" width="5" height="5" patternUnits="userSpaceOnUse">
            <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#18181b" strokeWidth="0.15" />
          </pattern>
          <linearGradient id="customer-screen-glow" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* Stage backdrop grid */}
        <rect
          x={bounds.minX}
          y={bounds.minY}
          width={bounds.width}
          height={bounds.height}
          fill="url(#customer-stage-grid)"
        />

        {/* Cinema Screen Indicator */}
        <g aria-label="Cinema screen">
          <path
            d={`M ${screenSpan.leftX} ${screenSpan.topY} Q ${screenSpan.midX} ${screenSpan.curvePeakY} ${screenSpan.rightX} ${screenSpan.topY}`}
            fill="none"
            stroke="#38bdf8"
            strokeWidth={0.9}
            strokeLinecap="round"
          />
          <path
            d={`M ${screenSpan.leftX} ${screenSpan.topY} Q ${screenSpan.midX} ${screenSpan.curvePeakY} ${screenSpan.rightX} ${screenSpan.topY} L ${screenSpan.rightX - 3} ${screenSpan.topY + 4.5} L ${screenSpan.leftX + 3} ${screenSpan.topY + 4.5} Z`}
            fill="url(#customer-screen-glow)"
          />
          <text
            x={screenSpan.midX}
            y={screenSpan.labelY}
            textAnchor="middle"
            fontSize={1.55}
            fontWeight={700}
            letterSpacing={0.18}
            fill="#bae6fd"
            pointerEvents="none"
          >
            {`SCREEN · ${seatMap.showtime.screenName.toUpperCase()}${screenDimensionNote}`}
          </text>
        </g>

        {/* Non-Seat Elements (Aisles, Walkways, Accessible Spaces, Exits) */}
        {seatMap.elements.map((el) => (
          <NonSeatLayoutElement key={el.id} element={el} />
        ))}

        {/* Seating Sections */}
        {seatMap.sections.map((section) => (
          <SeatMapSection
            key={section.id}
            section={section}
            seatStateById={seatStateById}
            inspectedSeatId={inspectedSeatId}
            onToggleSeat={onToggleSeat}
            onInspectSeat={onInspectSeat}
          />
        ))}
      </SeatMapViewport>

      {/* Floating Desktop Seat Inspector Chip */}
      {inspectedSeat ? (
        <div className="bg-background/90 border-border/80 pointer-events-none absolute right-3 bottom-24 hidden rounded-lg border px-3 py-1.5 text-xs shadow-lg sm:block">
          <span className="font-mono font-bold">{inspectedSeat.seatLabel}</span>
          <span className="text-muted-foreground">
            {' '}
            · {inspectedSeat.categoryName} ·{' '}
            {formatMoney(inspectedSeat.price, inspectedSeat.currency)}
          </span>
        </div>
      ) : null}

      <SeatLegend categories={seatMap.categories} />
    </div>
  );
}
