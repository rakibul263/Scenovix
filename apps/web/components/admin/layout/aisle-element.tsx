'use client';

import type { LayoutNonSeatElementDto } from '@scenovix/shared';
import * as React from 'react';

interface AisleElementProps {
  element: LayoutNonSeatElementDto;
  selected: boolean;
  readOnly?: boolean;
  onSelect: (element: LayoutNonSeatElementDto) => void;
}

export const AisleElement = React.memo(function AisleElement({
  element,
  selected,
  readOnly,
  onSelect,
}: AisleElementProps) {
  const isAccessibleSpace = element.elementType === 'ACCESSIBLE_SPACE';
  const isExit = element.elementType === 'EXIT';
  const fill = isAccessibleSpace ? '#064e3b' : isExit ? '#7c2d12' : '#27272a';
  const stroke = selected
    ? '#facc15'
    : isAccessibleSpace
      ? '#10b981'
      : isExit
        ? '#f97316'
        : '#52525b';

  const cx = element.xPosition + element.width / 2;
  const cy = element.yPosition + element.height / 2;

  return (
    <g
      transform={`rotate(${element.rotation}, ${cx}, ${cy})`}
      role={readOnly ? undefined : 'button'}
      tabIndex={readOnly ? undefined : 0}
      aria-label={`${element.elementType}: ${element.label}`}
      onClick={(e) => {
        if (readOnly) return;
        e.stopPropagation();
        onSelect(element);
      }}
      onKeyDown={(e) => {
        if (!readOnly && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          e.stopPropagation();
          onSelect(element);
        }
      }}
      className={readOnly ? undefined : 'cursor-pointer outline-none'}
      data-element-id={element.id}
    >
      <rect
        x={element.xPosition}
        y={element.yPosition}
        width={element.width}
        height={element.height}
        rx={0.6}
        fill={fill}
        fillOpacity={0.35}
        stroke={stroke}
        strokeWidth={selected ? 0.35 : 0.16}
        strokeDasharray="0.9 0.5"
      />
      <text
        x={cx}
        y={cy + 0.35}
        textAnchor="middle"
        fontSize={1.0}
        fontWeight={600}
        fill="#d4d4d8"
        className="pointer-events-none select-none"
      >
        {element.label}
      </text>
    </g>
  );
});
