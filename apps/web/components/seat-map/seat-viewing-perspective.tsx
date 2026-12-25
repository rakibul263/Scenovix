'use client';

import type { ScreenGeometry, SeatGeometry, ShowtimeSeatMapSectionDto } from '@scenovix/shared';
import { Compass, Eye, Info, Maximize2, Move, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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

export function SeatViewingPerspective({
  seat,
  screen,
  sections,
  selectedSeatIds,
  movieTitle,
  movieBannerUrl,
  onSelectSeatFrom3D,
  stageHeightClass = 'h-72 sm:h-[380px] lg:h-[420px]',
}: {
  seat: SeatGeometry | null;
  screen: ScreenGeometry;
  sections?: ShowtimeSeatMapSectionDto[];
  selectedSeatIds?: ReadonlySet<string>;
  movieTitle?: string;
  movieBannerUrl?: string | null;
  onSelectSeatFrom3D?: (seatId: string) => void;
  stageHeightClass?: string;
}) {
  const [expandedOpen, setExpandedOpen] = useState(false);
  const [viewMode, setViewMode] = useState<Theater3DViewMode>('pov');
  const [dragOffset, setDragOffset] = useState({ yaw: 0, pitch: 0 });

  // Reference geometry used when no seat is picked yet so the full 3D cinema hall & banner screen render immediately
  const fallbackReferenceSeat: SeatGeometry = useMemo(
    () => ({
      seatId: 'hall-preview',
      seatLabel: 'Center Hall',
      rowLabel: 'Center',
      sectionName: 'Auditorium Preview',
      sectionType: 'CENTER',
      xPosition: screen.screenPositionConfig?.centerX ?? screen.stageWidth / 2,
      yPosition: (screen.stageDepth || 100) * 0.56,
      zPosition: 1.5,
      elevationZ: 1.5,
    }),
    [screen.screenPositionConfig?.centerX, screen.stageDepth, screen.stageWidth],
  );

  const activeGeometry = seat ?? fallbackReferenceSeat;

  const estimate = useMemo(
    () => computeSeatViewingEstimate(activeGeometry, screen),
    [activeGeometry, screen],
  );

  const hasMovedCamera = Math.abs(dragOffset.yaw) > 0.01 || Math.abs(dragOffset.pitch) > 0.01;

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

  function renderStage(heightClass: string) {
    return (
      <div
        className={cn(
          'relative w-full overflow-hidden rounded-xl border border-white/10 bg-[#040407] select-none',
          heightClass,
        )}
        role="img"
        aria-label={
          seat
            ? `3D cinema screen perspective view from seat ${seat.seatLabel}`
            : `3D cinema auditorium preview for ${movieTitle ?? screen.screenName}`
        }
      >
        <Theater3DCanvas
          seat={seat}
          estimate={estimate}
          screen={screen}
          sections={sections}
          selectedSeatIds={selectedSeatIds}
          movieTitle={movieTitle}
          movieBannerUrl={movieBannerUrl}
          viewMode={viewMode}
          yawOffset={dragOffset.yaw}
          pitchOffset={dragOffset.pitch}
          onDragDelta={handleDragDelta}
          onSeatClick={onSelectSeatFrom3D}
        />

        {/* Top HUD Bar */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-black/85 via-black/45 to-transparent px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
            {seat ? (
              <>
                <span className="font-mono font-semibold text-white">Seat {seat.seatLabel}</span>
                <span className="hidden text-zinc-300 sm:inline">
                  · {seat.sectionName} · Row {seat.rowLabel}
                </span>
              </>
            ) : (
              <span className="font-medium text-zinc-200">
                Center Auditorium Preview · Click any seat below to view from that row
              </span>
            )}
          </div>
          <span className="inline-flex items-center gap-1 rounded border border-white/10 bg-black/55 px-2 py-0.5 text-[11px] text-zinc-300">
            <Move className="h-3 w-3 text-zinc-400" aria-hidden="true" />
            Drag to look around · Click seats in 3D
          </span>
        </div>

        {/* Bottom Camera Controls */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-t from-black/90 via-black/55 to-transparent px-3.5 py-2.5">
          <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-white/10 bg-black/75 p-0.5 backdrop-blur-sm">
            {VIEW_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => handleModeChange(m.id)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                  viewMode === m.id
                    ? 'bg-primary text-primary-foreground'
                    : 'text-zinc-300 hover:bg-white/10 hover:text-white',
                )}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="pointer-events-auto flex items-center gap-2 text-xs text-zinc-300">
            {hasMovedCamera ? (
              <button
                type="button"
                onClick={() => setDragOffset({ yaw: 0, pitch: 0 })}
                className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/75 px-2.5 py-1 text-xs text-white hover:bg-white/10"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset Angle
              </button>
            ) : null}
            {seat && estimate.screenCoverageAngleDegrees !== null ? (
              <span className="rounded bg-black/60 px-2 py-0.5 font-mono text-[11px] text-zinc-300 tabular-nums">
                ~{Math.round(estimate.screenCoverageAngleDegrees)}° FOV
              </span>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="Interactive 3D auditorium seat view"
      className="bg-card space-y-3 rounded-xl border border-white/[0.09] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Eye className="text-primary h-4 w-4 shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-white">Seat Viewing Perspective</h2>
          {movieTitle ? (
            <Badge variant="outline" className="hidden font-normal sm:inline-flex">
              Now on screen: {movieTitle}
            </Badge>
          ) : null}
        </div>

        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={() => setExpandedOpen(true)}
          title="Open fullscreen 3D theater view"
        >
          <Maximize2 className="h-3 w-3" aria-hidden="true" />
          Fullscreen 3D
        </Button>
      </div>

      {estimate.available ? (
        renderStage(stageHeightClass)
      ) : (
        <div className="border-border/80 rounded-lg border border-dashed px-4 py-8 text-center text-xs">
          <p className="font-medium">3D preview unavailable</p>
          <p className="text-muted-foreground mt-1">
            {estimate.unavailableReason ?? 'Insufficient screen layout geometry.'}
          </p>
        </div>
      )}

      {/* Sightline Badges & Geometric Details when a seat is selected or inspected */}
      {seat && estimate.available ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3.5 py-2.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            {estimate.guidanceLabels.map((label) => (
              <Badge key={label} variant="secondary" className="text-[11px]">
                {label}
              </Badge>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 font-mono text-xs tabular-nums">
            <span className="text-muted-foreground inline-flex items-center gap-1">
              <Compass className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              {estimate.horizontalAngleDegrees !== null
                ? `${estimate.horizontalAngleDegrees}° (${estimate.horizontalDirection})`
                : estimate.horizontalDirection}
            </span>
            <span className="text-zinc-300">
              {estimate.hasPhysicalScale && estimate.estimatedDistanceMeters !== null
                ? `${Math.round(estimate.estimatedDistanceMeters)} m`
                : `${Math.round(estimate.relativeDistanceRatio * 100)}% hall depth`}
            </span>
            {estimate.verticalAngleDegrees !== null ? (
              <span className="text-zinc-400">
                ~{Math.round(estimate.verticalAngleDegrees)}° tilt
              </span>
            ) : null}
          </div>
        </div>
      ) : null}

      <p className="text-muted-foreground flex items-start gap-1.5 text-[11px] leading-relaxed">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{VIEWING_PERSPECTIVE_DISCLAIMER}</span>
      </p>

      <Dialog open={expandedOpen} onOpenChange={setExpandedOpen}>
        <DialogContent className="max-w-5xl">
          <DialogHeader>
            <DialogTitle>
              3D Theater View —{' '}
              {seat
                ? `Seat ${seat.seatLabel} (${seat.sectionName}, Row ${seat.rowLabel})`
                : movieTitle || screen.screenName}
            </DialogTitle>
            <DialogDescription>
              Drag directly across the hall to look around, click any highlighted seat, or switch
              between Eye-Level POV, 3D Hall, and Side Tier modes.
            </DialogDescription>
          </DialogHeader>
          {renderStage('h-80 sm:h-[480px]')}
        </DialogContent>
      </Dialog>
    </section>
  );
}
