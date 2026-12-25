'use client';

import type { ScreenGeometry, SeatGeometry, ShowtimeSeatMapSectionDto } from '@scenovix/shared';
import { Compass, Eye, Info, Maximize2, Monitor, Move, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

import {
  computeSeatViewingEstimate,
  VIEWING_PERSPECTIVE_DISCLAIMER,
} from './seat-viewing-geometry';
import { Theater3DCanvas, type Theater3DViewMode } from './theater-3d-canvas';

const VIEW_MODES: Array<{ id: Theater3DViewMode; label: string }> = [
  { id: 'pov', label: 'Eye-Level POV' },
  { id: 'hall', label: '3D Hall' },
  { id: 'side', label: 'Side Tier' },
];

function Theater3DStage({
  seat,
  estimate,
  screen,
  sections,
  selectedSeatIds,
  movieTitle,
  viewMode,
  onChangeMode,
  yawOffset,
  pitchOffset,
  onDragDelta,
  onResetCamera,
  large = false,
}: {
  seat: SeatGeometry;
  estimate: NonNullable<ReturnType<typeof computeSeatViewingEstimate>>;
  screen: ScreenGeometry;
  sections?: ShowtimeSeatMapSectionDto[];
  selectedSeatIds?: ReadonlySet<string>;
  movieTitle?: string;
  viewMode: Theater3DViewMode;
  onChangeMode: (mode: Theater3DViewMode) => void;
  yawOffset: number;
  pitchOffset: number;
  onDragDelta: (dYaw: number, dPitch: number) => void;
  onResetCamera: () => void;
  large?: boolean;
}) {
  const hasMovedCamera = Math.abs(yawOffset) > 0.01 || Math.abs(pitchOffset) > 0.01;

  return (
    <div
      className={cn(
        'relative w-full overflow-hidden border border-white/10 bg-[#050509] select-none',
        large ? 'h-80 rounded-xl sm:h-[420px]' : 'h-60 rounded-lg',
      )}
      role="img"
      aria-label={`3D cinema screen perspective view from seat ${seat.seatLabel}`}
    >
      {/* Interactive 3D Canvas */}
      <Theater3DCanvas
        seat={seat}
        estimate={estimate}
        screen={screen}
        sections={sections}
        selectedSeatIds={selectedSeatIds}
        movieTitle={movieTitle}
        viewMode={viewMode}
        yawOffset={yawOffset}
        pitchOffset={pitchOffset}
        large={large}
        onDragDelta={onDragDelta}
      />

      {/* Top HUD Bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between gap-2 bg-gradient-to-b from-black/85 via-black/40 to-transparent px-3 py-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
          <span className="font-mono font-semibold text-white">Seat {seat.seatLabel}</span>
          <span className="hidden text-zinc-400 sm:inline">
            · {seat.sectionName} · Row {seat.rowLabel}
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded border border-white/10 bg-black/50 px-1.5 py-0.5 text-[10px] text-zinc-300">
          <Move className="h-2.5 w-2.5 text-zinc-400" aria-hidden="true" />
          Drag to orbit 3D
        </span>
      </div>

      {/* Bottom Camera Mode Switcher + Reset */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-2.5 py-2">
        <div className="pointer-events-auto flex items-center gap-1 rounded-md border border-white/10 bg-black/75 p-0.5 backdrop-blur-sm">
          {VIEW_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeMode(m.id)}
              className={cn(
                'rounded px-2 py-0.5 text-[10px] font-medium transition-colors',
                viewMode === m.id
                  ? 'bg-primary text-primary-foreground'
                  : 'text-zinc-300 hover:bg-white/10 hover:text-white',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="pointer-events-auto flex items-center gap-2 text-[10px] text-zinc-300">
          {hasMovedCamera ? (
            <button
              type="button"
              onClick={onResetCamera}
              className="inline-flex items-center gap-1 rounded border border-white/15 bg-black/75 px-2 py-0.5 text-[10px] text-white hover:bg-white/10"
            >
              <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
              Reset Angle
            </button>
          ) : null}
          {estimate.screenCoverageAngleDegrees !== null ? (
            <span className="font-mono text-zinc-400 tabular-nums">
              ~{Math.round(estimate.screenCoverageAngleDegrees)}° FOV
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export function SeatViewingPerspective({
  seat,
  screen,
  sections,
  selectedSeatIds,
  movieTitle,
}: {
  seat: SeatGeometry | null;
  screen: ScreenGeometry;
  sections?: ShowtimeSeatMapSectionDto[];
  selectedSeatIds?: ReadonlySet<string>;
  movieTitle?: string;
}) {
  const [expandedOpen, setExpandedOpen] = useState(false);
  const [viewMode, setViewMode] = useState<Theater3DViewMode>('pov');
  const [dragOffset, setDragOffset] = useState({ yaw: 0, pitch: 0 });

  const estimate = useMemo(() => {
    if (!seat) return null;
    return computeSeatViewingEstimate(seat, screen);
  }, [screen, seat]);

  function handleDragDelta(dYaw: number, dPitch: number) {
    setDragOffset((prev) => ({
      yaw: Math.max(-0.9, Math.min(0.9, prev.yaw - dYaw)),
      pitch: Math.max(-0.45, Math.min(0.45, prev.pitch - dPitch)),
    }));
  }

  function handleModeChange(mode: Theater3DViewMode) {
    setViewMode(mode);
    setDragOffset({ yaw: 0, pitch: 0 });
  }

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Eye className="text-primary h-4 w-4" aria-hidden="true" />
            <span>Seat Viewing Perspective</span>
          </CardTitle>
          {seat && estimate?.available ? (
            <Button
              type="button"
              variant="outline"
              size="xs"
              onClick={() => setExpandedOpen(true)}
              title="Open large interactive 3D auditorium view"
            >
              <Maximize2 className="h-3 w-3" aria-hidden="true" />
              3D Theater
            </Button>
          ) : null}
        </div>
        <CardDescription className="text-xs">
          Click any seat to fly inside the 3D auditorium. Drag canvas to look around.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {!seat ? (
          <div className="border-border/80 bg-background/40 rounded-lg border border-dashed px-4 py-8 text-center text-xs">
            <Monitor className="text-muted-foreground mx-auto mb-2 h-6 w-6" aria-hidden="true" />
            <p className="font-medium">No seat inspected</p>
            <p className="text-muted-foreground mt-1">
              Click or hover any seat on the map to preview the 3D cinema view from that row and
              angle.
            </p>
          </div>
        ) : !estimate?.available ? (
          <div className="border-border/80 rounded-lg border border-dashed px-4 py-6 text-center text-xs">
            <p className="font-medium">3D preview unavailable</p>
            <p className="text-muted-foreground mt-1">
              {estimate?.unavailableReason ?? 'Insufficient screen layout geometry.'}
            </p>
          </div>
        ) : (
          <>
            <Theater3DStage
              seat={seat}
              estimate={estimate}
              screen={screen}
              sections={sections}
              selectedSeatIds={selectedSeatIds}
              movieTitle={movieTitle}
              viewMode={viewMode}
              onChangeMode={handleModeChange}
              yawOffset={dragOffset.yaw}
              pitchOffset={dragOffset.pitch}
              onDragDelta={handleDragDelta}
              onResetCamera={() => setDragOffset({ yaw: 0, pitch: 0 })}
            />

            {/* Descriptive Guidance Tags */}
            <div className="flex flex-wrap gap-1.5">
              {estimate.guidanceLabels.map((label) => (
                <Badge key={label} variant="secondary" className="text-[11px]">
                  {label}
                </Badge>
              ))}
            </div>

            {/* Geometric Estimates */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="border-border/70 bg-background/50 rounded-md border p-2.5">
                <p className="text-muted-foreground flex items-center gap-1 text-[11px]">
                  <Compass className="h-3 w-3" aria-hidden="true" />
                  Viewing angle
                </p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums">
                  {estimate.horizontalAngleDegrees !== null
                    ? `${estimate.horizontalAngleDegrees}° (${estimate.horizontalDirection})`
                    : estimate.horizontalDirection}
                </p>
              </div>

              <div className="border-border/70 bg-background/50 rounded-md border p-2.5">
                <p className="text-muted-foreground text-[11px]">
                  {estimate.hasPhysicalScale ? 'Distance' : 'Hall depth'}
                </p>
                <p className="mt-0.5 font-mono font-semibold tabular-nums">
                  {estimate.hasPhysicalScale && estimate.estimatedDistanceMeters !== null
                    ? `${Math.round(estimate.estimatedDistanceMeters)} m`
                    : `${Math.round(estimate.relativeDistanceRatio * 100)}% back`}
                </p>
              </div>

              {estimate.screenCoverageAngleDegrees !== null ? (
                <div className="border-border/70 bg-background/50 rounded-md border p-2.5">
                  <p className="text-muted-foreground text-[11px]">Screen coverage</p>
                  <p className="mt-0.5 font-mono font-semibold tabular-nums">
                    ~{Math.round(estimate.screenCoverageAngleDegrees)}° FOV
                  </p>
                </div>
              ) : null}

              {estimate.verticalAngleDegrees !== null ? (
                <div className="border-border/70 bg-background/50 rounded-md border p-2.5">
                  <p className="text-muted-foreground text-[11px]">Screen tilt</p>
                  <p className="mt-0.5 font-mono font-semibold tabular-nums">
                    ~{Math.round(estimate.verticalAngleDegrees)}°
                  </p>
                </div>
              ) : null}
            </div>

            <Dialog open={expandedOpen} onOpenChange={setExpandedOpen}>
              <DialogContent className="max-w-3xl">
                <DialogHeader>
                  <DialogTitle>
                    3D Auditorium View — Seat {seat.seatLabel} ({seat.sectionName}, Row{' '}
                    {seat.rowLabel})
                  </DialogTitle>
                  <DialogDescription>
                    Drag directly on the 3D hall canvas to look around, or switch between Eye-Level
                    POV, 3D Hall, and Side Tier perspectives.
                  </DialogDescription>
                </DialogHeader>
                <Theater3DStage
                  seat={seat}
                  estimate={estimate}
                  screen={screen}
                  sections={sections}
                  selectedSeatIds={selectedSeatIds}
                  movieTitle={movieTitle}
                  viewMode={viewMode}
                  onChangeMode={handleModeChange}
                  yawOffset={dragOffset.yaw}
                  pitchOffset={dragOffset.pitch}
                  onDragDelta={handleDragDelta}
                  onResetCamera={() => setDragOffset({ yaw: 0, pitch: 0 })}
                  large
                />
              </DialogContent>
            </Dialog>
          </>
        )}

        <p className="border-border/60 text-muted-foreground flex items-start gap-1.5 border-t pt-2.5 text-[11px] leading-relaxed">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{VIEWING_PERSPECTIVE_DISCLAIMER}</span>
        </p>
      </CardContent>
    </Card>
  );
}
