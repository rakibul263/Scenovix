'use client';

import { Maximize2, Move, RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';

import type { StageBounds } from './seat-map-adapter';

interface TouchPoint {
  x: number;
  y: number;
}

function distanceBetween(a: TouchPoint, b: TouchPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function SeatMapViewport({
  bounds,
  screenLabel,
  children,
}: {
  bounds: StageBounds;
  screenLabel: string;
  children: ReactNode;
}) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const activePointers = useRef<Map<number, TouchPoint>>(new Map());
  const panOrigin = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const pinchStart = useRef<{ distance: number; zoom: number } | null>(null);

  const viewBoxWidth = bounds.width / zoom;
  const viewBoxHeight = bounds.height / zoom;
  const maxPanX = bounds.width * 0.45;
  const maxPanY = bounds.height * 0.45;
  const clampedPanX = Math.max(-maxPanX, Math.min(maxPanX, pan.x));
  const clampedPanY = Math.max(-maxPanY, Math.min(maxPanY, pan.y));

  const viewBoxX = bounds.minX + (bounds.width - viewBoxWidth) / 2 - clampedPanX;
  const viewBoxY = bounds.minY + (bounds.height - viewBoxHeight) / 2 - clampedPanY;

  function resetView() {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }

  function handlePointerDown(e: React.PointerEvent<SVGSVGElement>) {
    // Only pan with left click or touch
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.current.size === 1) {
      panOrigin.current = { x: e.clientX, y: e.clientY, panX: clampedPanX, panY: clampedPanY };
      pinchStart.current = null;
    } else if (activePointers.current.size === 2) {
      const pts = Array.from(activePointers.current.values());
      pinchStart.current = {
        distance: distanceBetween(pts[0]!, pts[1]!),
        zoom,
      };
      panOrigin.current = null;
    }
  }

  function handlePointerMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!activePointers.current.has(e.pointerId)) return;
    activePointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointers.current.size === 2 && pinchStart.current) {
      const pts = Array.from(activePointers.current.values());
      const dist = distanceBetween(pts[0]!, pts[1]!);
      if (pinchStart.current.distance > 10) {
        const nextZoom = Math.max(
          0.75,
          Math.min(3, pinchStart.current.zoom * (dist / pinchStart.current.distance)),
        );
        setZoom(Number(nextZoom.toFixed(2)));
      }
      return;
    }

    if (activePointers.current.size === 1 && panOrigin.current) {
      const moveDist = Math.hypot(e.clientX - panOrigin.current.x, e.clientY - panOrigin.current.y);
      if (moveDist < 4) return;
      const scale = Math.max(0.08, bounds.width / 800 / zoom);
      const dx = (e.clientX - panOrigin.current.x) * scale;
      const dy = (e.clientY - panOrigin.current.y) * scale;
      setPan({
        x: Math.max(-maxPanX, Math.min(maxPanX, panOrigin.current.panX + dx)),
        y: Math.max(-maxPanY, Math.min(maxPanY, panOrigin.current.panY + dy)),
      });
    }
  }

  function handlePointerUpOrCancel(e: React.PointerEvent<SVGSVGElement>) {
    activePointers.current.delete(e.pointerId);
    if (activePointers.current.size < 2) {
      pinchStart.current = null;
    }
    if (activePointers.current.size === 0) {
      panOrigin.current = null;
    }
  }

  return (
    <div className="flex flex-col">
      {/* Toolbar */}
      <div className="border-border/80 bg-card/70 flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs">
        <div className="text-muted-foreground flex items-center gap-2">
          <Move className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">Drag to pan · Zoom {Math.round(zoom * 100)}%</span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            aria-label="Zoom out seat map"
            onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.2).toFixed(2))))}
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-xs"
            aria-label="Zoom in seat map"
            onClick={() => setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))}
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="xs"
            aria-label="Fit seat map to screen"
            onClick={resetView}
          >
            <Maximize2 className="h-3 w-3" />
            Fit
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label="Reset zoom and pan"
            onClick={resetView}
          >
            <RotateCcw className="h-3 w-3" />
            Reset
          </Button>
        </div>
      </div>

      {/* Responsive SVG Canvas */}
      <div className="relative h-[380px] w-full overflow-hidden bg-zinc-950/95 sm:h-[480px] lg:h-[540px]">
        <svg
          role="img"
          aria-label={`Interactive seat map for ${screenLabel}`}
          viewBox={`${viewBoxX} ${viewBoxY} ${viewBoxWidth} ${viewBoxHeight}`}
          className="h-full w-full touch-none select-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUpOrCancel}
          onPointerCancel={handlePointerUpOrCancel}
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.15 : -0.15;
              setZoom((z) => Math.max(0.75, Math.min(3, Number((z + delta).toFixed(2)))));
            }
          }}
        >
          {children}
        </svg>
      </div>
    </div>
  );
}
