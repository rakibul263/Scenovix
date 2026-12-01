'use client';

import type {
  LayoutNonSeatElementDto,
  LayoutRowDto,
  LayoutSeatDto,
  LayoutSectionDto,
  SeatCategoryDto,
} from '@scenovix/shared';
import { Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';

import { AisleElement } from './aisle-element';
import type { LayoutSelection } from './layout-helpers';
import { SectionElement } from './section-element';

interface SeatLayoutCanvasProps {
  screenLabel: string;
  stageWidth: number;
  stageDepth: number;
  sections: LayoutSectionDto[];
  elements: LayoutNonSeatElementDto[];
  categories: SeatCategoryDto[];
  selection: LayoutSelection;
  readOnly?: boolean;
  onSelect: (selection: LayoutSelection) => void;
}

export function SeatLayoutCanvas({
  screenLabel,
  stageWidth,
  stageDepth,
  sections,
  elements,
  categories,
  selection,
  readOnly = false,
  onSelect,
}: SeatLayoutCanvasProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragOrigin = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  const categoryMap = useMemo(() => new Map(categories.map((cat) => [cat.id, cat])), [categories]);

  const selectedSectionId = selection?.type === 'section' ? selection.id : null;
  const selectedRowId = selection?.type === 'row' ? selection.id : null;
  const selectedSeatId = selection?.type === 'seat' ? selection.id : null;
  const selectedElementId = selection?.type === 'element' ? selection.id : null;

  const viewBoxWidth = Math.max(40, stageWidth / zoom);
  const viewBoxHeight = Math.max(40, stageDepth / zoom);
  const viewBoxX = Math.max(-40, Math.min(stageWidth, (stageWidth - viewBoxWidth) / 2 - pan.x));
  const viewBoxY = Math.max(-25, Math.min(stageDepth, (stageDepth - viewBoxHeight) / 2 - pan.y));

  const handleMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    dragOrigin.current = { x: e.clientX, y: e.clientY, panX: pan.x, panY: pan.y };
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const origin = dragOrigin.current;
    if (!origin) return;
    const dx = (e.clientX - origin.x) * (0.14 / zoom);
    const dy = (e.clientY - origin.y) * (0.14 / zoom);
    setPan({ x: origin.panX + dx, y: origin.panY + dy });
  };

  const handleMouseUp = () => {
    dragOrigin.current = null;
  };

  return (
    <div className="border-border flex flex-col overflow-hidden rounded-xl border bg-zinc-950/90">
      {/* Canvas Toolbar */}
      <div className="border-border/80 bg-card/70 flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs">
        <div className="text-muted-foreground flex items-center gap-2">
          <Move className="h-3.5 w-3.5" />
          <span>
            Stage {stageWidth} × {stageDepth} · Zoom {Math.round(zoom * 100)}%
          </span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            aria-label="Zoom out"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            aria-label="Zoom in"
            onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.15).toFixed(2))))}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            aria-label="Reset canvas view"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </Button>
        </div>
      </div>

      {/* SVG Interactive Stage */}
      <div className="relative h-[540px] w-full overflow-hidden">
        <svg
          role="img"
          aria-label="Interactive Cinema Seat Layout Canvas"
          viewBox={`${viewBoxX} ${viewBoxY} ${viewBoxWidth} ${viewBoxHeight}`}
          className="h-full w-full touch-none select-none"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onClick={() => onSelect(null)}
        >
          <defs>
            <pattern id="layout-grid-pattern" width="5" height="5" patternUnits="userSpaceOnUse">
              <path d="M 5 0 L 0 0 0 5" fill="none" stroke="#27272a" strokeWidth="0.12" />
            </pattern>
            <linearGradient id="screen-glow" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.6" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </linearGradient>
          </defs>

          <rect
            x={0}
            y={0}
            width={stageWidth}
            height={stageDepth}
            fill="url(#layout-grid-pattern)"
            stroke="#3f3f46"
            strokeWidth={0.25}
          />

          {/* Auditorium Screen Bar */}
          <g>
            <path
              d={`M ${stageWidth * 0.15} 4.2 Q ${stageWidth * 0.5} 1.2 ${stageWidth * 0.85} 4.2`}
              fill="none"
              stroke="#38bdf8"
              strokeWidth={1.1}
              strokeLinecap="round"
            />
            <path
              d={`M ${stageWidth * 0.15} 4.2 Q ${stageWidth * 0.5} 1.2 ${stageWidth * 0.85} 4.2 L ${stageWidth * 0.8} 9.5 L ${stageWidth * 0.2} 9.5 Z`}
              fill="url(#screen-glow)"
              opacity={0.35}
            />
            <text
              x={stageWidth / 2}
              y={7.2}
              textAnchor="middle"
              fontSize={1.7}
              fontWeight={700}
              letterSpacing={0.2}
              fill="#7dd3fc"
            >
              SCREEN · {screenLabel.toUpperCase()}
            </text>
          </g>

          {/* Non-Seat Elements (Aisles, Walkways, Accessible Spaces, Exits) */}
          {elements.map((element) => (
            <AisleElement
              key={element.id}
              element={element}
              selected={selectedElementId === element.id}
              readOnly={readOnly}
              onSelect={(el) => onSelect({ type: 'element', id: el.id })}
            />
          ))}

          {/* Seating Sections -> Rows -> Seats */}
          {sections.map((section) => (
            <SectionElement
              key={section.id}
              section={section}
              categoryMap={categoryMap}
              selectedSectionId={selectedSectionId}
              selectedRowId={selectedRowId}
              selectedSeatId={selectedSeatId}
              readOnly={readOnly}
              onSelectSection={(sec: LayoutSectionDto) => onSelect({ type: 'section', id: sec.id })}
              onSelectRow={(row: LayoutRowDto, secId: string) =>
                onSelect({ type: 'row', sectionId: secId, id: row.id })
              }
              onSelectSeat={(seat: LayoutSeatDto) =>
                onSelect({
                  type: 'seat',
                  sectionId: seat.sectionId,
                  rowId: seat.rowId,
                  id: seat.id,
                })
              }
            />
          ))}
        </svg>
      </div>

      {/* Category Color Legend */}
      <div className="border-border/80 bg-card/60 flex flex-wrap items-center gap-4 border-t px-4 py-2.5 text-xs">
        {categories
          .filter((cat) => cat.isActive)
          .map((cat) => (
            <div key={cat.id} className="flex items-center gap-1.5">
              <span
                className="border-border inline-block h-3 w-3 rounded-xs border"
                style={{ backgroundColor: cat.colorHex ?? '#64748b' }}
              />
              <span>{cat.name}</span>
            </div>
          ))}
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-full bg-emerald-500" />
          <span>Accessible Indicator</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="inline-block h-3 w-3 rounded-xs border border-dashed border-zinc-500 bg-zinc-800" />
          <span>Aisle / Non-Seat Zone</span>
        </div>
      </div>
    </div>
  );
}
