'use client';

import type { ScreenGeometry, SeatGeometry, ShowtimeSeatMapSectionDto } from '@scenovix/shared';
import {
  ArrowLeft,
  Compass,
  Eye,
  Info,
  Maximize2,
  Move,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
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
import {
  type Hovered3DSeatInfo,
  Theater3DCanvas,
  type Theater3DViewMode,
} from './theater-3d-canvas';

const POV_SUBMODES: Array<{ id: Exclude<Theater3DViewMode, 'overview'>; label: string }> = [
  { id: 'pov', label: 'Eye-Level POV' },
  { id: 'hall', label: '3D Hall' },
  { id: 'side', label: 'Side Tier' },
];

export function SeatViewingPerspective({
  seat,
  screen,
  sections,
  selectedSeatIds,
  myHeldSeatIds,
  movieTitle,
  movieBannerUrl,
  onSelectSeatFrom3D,
  onDeselectSeatFrom3D,
  controlledViewMode,
  onChangeViewMode,
  stageHeightClass = 'h-[430px] sm:h-[520px] lg:h-[580px]',
  defaultViewMode = 'overview',
}: {
  seat: SeatGeometry | null;
  screen: ScreenGeometry;
  sections?: ShowtimeSeatMapSectionDto[];
  selectedSeatIds?: ReadonlySet<string>;
  myHeldSeatIds?: ReadonlySet<string>;
  movieTitle?: string;
  movieBannerUrl?: string | null;
  onSelectSeatFrom3D?: (seatId: string) => void;
  onDeselectSeatFrom3D?: (seatId: string) => void;
  controlledViewMode?: Theater3DViewMode;
  onChangeViewMode?: (mode: Theater3DViewMode) => void;
  stageHeightClass?: string;
  defaultViewMode?: Theater3DViewMode;
}) {
  const [expandedOpen, setExpandedOpen] = useState(false);
  const [internalMode, setInternalMode] = useState<Theater3DViewMode>(defaultViewMode);
  const [dragOffset, setDragOffset] = useState({ yaw: 0, pitch: 0 });
  const [overviewZoom, setOverviewZoom] = useState(0);
  const [hoveredSeat, setHoveredSeat] = useState<Hovered3DSeatInfo | null>(null);

  const viewMode = controlledViewMode ?? internalMode;
  const setViewMode = (next: Theater3DViewMode) => {
    setDragOffset({ yaw: 0, pitch: 0 });
    setHoveredSeat(null);
    if (onChangeViewMode) {
      onChangeViewMode(next);
    } else {
      setInternalMode(next);
    }
  };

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
  const isSelectedSeat = Boolean(seat && selectedSeatIds?.has(seat.seatId));

  function handleDragDelta(dYaw: number, dPitch: number) {
    setDragOffset((prev) => ({
      yaw: Math.max(-0.9, Math.min(0.9, prev.yaw - dYaw)),
      pitch: Math.max(-0.45, Math.min(0.45, prev.pitch - dPitch)),
    }));
  }

  function renderStage(heightClass: string) {
    const isOverview = viewMode === 'overview';
    return (
      <div
        className={cn(
          'relative w-full overflow-hidden rounded-xl border border-white/10 bg-[#040407] select-none',
          heightClass,
        )}
        role="region"
        aria-label={
          isOverview
            ? `3D Cinema Hall — click any available seat to see its view`
            : `3D cinema screen perspective view from seat ${activeGeometry.seatLabel}`
        }
      >
        <Theater3DCanvas
          seat={seat}
          estimate={estimate}
          screen={screen}
          sections={sections}
          selectedSeatIds={selectedSeatIds}
          myHeldSeatIds={myHeldSeatIds}
          movieTitle={movieTitle}
          movieBannerUrl={movieBannerUrl}
          viewMode={viewMode}
          yawOffset={dragOffset.yaw}
          pitchOffset={dragOffset.pitch}
          overviewZoom={overviewZoom}
          onDragDelta={handleDragDelta}
          onSeatClick={onSelectSeatFrom3D}
          onHoverSeat={setHoveredSeat}
        />

        {/* Floating Hovered Seat Tooltip */}
        {hoveredSeat ? (
          <div
            style={{ left: `${hoveredSeat.x}px`, top: `${hoveredSeat.y}px` }}
            className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-full rounded-lg border border-white/20 bg-black/90 px-2.5 py-1.5 text-center text-[11px] shadow-xl backdrop-blur-sm"
          >
            <p className="font-mono font-semibold text-white">
              {hoveredSeat.seatLabel} · {hoveredSeat.categoryName} · {hoveredSeat.priceFormatted}
            </p>
            <p className="text-[10px] text-zinc-300">
              {hoveredSeat.isSelectable
                ? hoveredSeat.isSelected
                  ? 'Selected — Click to preview view'
                  : 'Click to select & enter seat POV'
                : hoveredSeat.state}
            </p>
          </div>
        ) : null}

        {/* Top HUD Overlay */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-b from-black/85 via-black/45 to-transparent px-3.5 py-2.5 text-xs">
          <div className="pointer-events-auto flex flex-wrap items-center gap-2">
            {!isOverview ? (
              <Button
                type="button"
                size="xs"
                variant="secondary"
                onClick={() => setViewMode('overview')}
                className="border border-white/20 bg-black/80 text-white hover:bg-white/15"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back to All Seats
              </Button>
            ) : null}

            <div className="flex items-center gap-2 rounded-md border border-white/10 bg-black/65 px-2.5 py-1">
              <span className="h-2 w-2 rounded-full bg-rose-500" aria-hidden="true" />
              {isOverview ? (
                <span className="font-medium text-zinc-100">
                  3D Hall Seats · Click any seat to preview view
                </span>
              ) : (
                <span className="font-mono font-semibold text-white">
                  {seat ? `Seat ${seat.seatLabel} · ${seat.sectionName}` : 'Seat POV'}
                </span>
              )}
            </div>

            {!isOverview && seat && isSelectedSeat && onDeselectSeatFrom3D ? (
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => {
                  onDeselectSeatFrom3D(seat.seatId);
                  setViewMode('overview');
                }}
                className="border-rose-500/40 bg-rose-950/60 text-rose-200 hover:bg-rose-900/70"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                Remove Seat
              </Button>
            ) : null}
          </div>

          <span className="hidden items-center gap-1 rounded border border-white/10 bg-black/55 px-2 py-1 text-[11px] text-zinc-300 sm:inline-flex">
            <Move className="h-3 w-3 text-zinc-400" aria-hidden="true" />
            Drag to look around
          </span>
        </div>

        {/* Bottom Interactive Controls & 3D Legend */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-t from-black/95 via-black/65 to-transparent px-3.5 py-2.5">
          {isOverview ? (
            <div className="pointer-events-auto flex flex-wrap items-center gap-3 rounded-lg border border-white/10 bg-black/75 px-3 py-1.5 text-[11px] text-zinc-200 backdrop-blur-sm">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs border border-rose-400/50 bg-[#3f1522]" />
                Available
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs border border-rose-300 bg-[#e11d48]" />
                Selected
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs border border-emerald-300 bg-[#059669]" />
                Your Hold
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-xs border border-zinc-600 bg-[#1e1f28]" />
                Sold / Held
              </span>
            </div>
          ) : (
            <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-white/10 bg-black/75 p-0.5 backdrop-blur-sm">
              {POV_SUBMODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setViewMode(m.id)}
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
          )}

          <div className="pointer-events-auto flex items-center gap-1.5 text-xs text-zinc-300">
            {isOverview ? (
              <>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="outline"
                  aria-label="Zoom out 3D hall"
                  disabled={overviewZoom <= -0.4}
                  onClick={() =>
                    setOverviewZoom((z) => Math.max(-0.4, Number((z - 0.35).toFixed(2))))
                  }
                  className="border-white/15 bg-black/75 text-white"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="outline"
                  aria-label="Zoom in 3D hall"
                  disabled={overviewZoom >= 1.4}
                  onClick={() =>
                    setOverviewZoom((z) => Math.min(1.4, Number((z + 0.35).toFixed(2))))
                  }
                  className="border-white/15 bg-black/75 text-white"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </Button>
              </>
            ) : null}

            {hasMovedCamera || overviewZoom !== 0 ? (
              <button
                type="button"
                onClick={() => {
                  setDragOffset({ yaw: 0, pitch: 0 });
                  setOverviewZoom(0);
                }}
                className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-black/75 px-2.5 py-1 text-xs text-white hover:bg-white/10"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                Reset
              </button>
            ) : null}

            {!isOverview && seat && estimate.screenCoverageAngleDegrees !== null ? (
              <span className="rounded bg-black/65 px-2 py-1 font-mono text-[11px] text-zinc-200 tabular-nums">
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
      aria-label="Interactive 3D auditorium seat selector"
      className="bg-card space-y-3 rounded-xl border border-white/[0.09] p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Eye className="text-primary h-4 w-4 shrink-0" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-white">Seat Viewing Perspective</h2>
          {movieTitle ? (
            <Badge variant="outline" className="font-normal">
              On Screen: {movieTitle}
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

      {/* Sightline Badges & Geometric Details when inspecting a seat */}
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
              3D Cinema Hall —{' '}
              {viewMode === 'overview'
                ? `${movieTitle || screen.screenName} · Choose Your Seat`
                : `Seat ${activeGeometry.seatLabel} (${activeGeometry.sectionName})`}
            </DialogTitle>
            <DialogDescription>
              Click any seat inside the 3D auditorium to fly into its screen view, or click Back to
              All Seats to return to the full hall overview.
            </DialogDescription>
          </DialogHeader>
          {renderStage('h-80 sm:h-[520px]')}
        </DialogContent>
      </Dialog>
    </section>
  );
}
