'use client';

import type { ScreenGeometry, SeatGeometry } from '@scenovix/shared';
import { Compass, Eye, Info, Monitor } from 'lucide-react';
import { useMemo } from 'react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

import {
  computeSeatViewingEstimate,
  VIEWING_PERSPECTIVE_DISCLAIMER,
} from './seat-viewing-geometry';

export function SeatViewingPerspective({
  seat,
  screen,
}: {
  seat: SeatGeometry | null;
  screen: ScreenGeometry;
}) {
  const estimate = useMemo(() => {
    if (!seat) return null;
    return computeSeatViewingEstimate(seat, screen);
  }, [screen, seat]);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-sm">
          <Eye className="text-primary h-4 w-4" aria-hidden="true" />
          Seat Viewing Perspective
        </CardTitle>
        <CardDescription className="text-xs">
          Approximate geometric screen view from your selected or highlighted seat.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {!seat ? (
          <div className="border-border/80 bg-background/40 rounded-lg border border-dashed px-4 py-7 text-center text-xs">
            <Monitor className="text-muted-foreground mx-auto mb-2 h-6 w-6" aria-hidden="true" />
            <p className="font-medium">No Seat Highlighted</p>
            <p className="text-muted-foreground mt-1">
              Click or focus any seat on the map to preview its approximate screen alignment and
              viewing angle.
            </p>
          </div>
        ) : !estimate?.available ? (
          <div className="border-border/80 rounded-lg border border-dashed px-4 py-6 text-center text-xs">
            <p className="font-medium">Preview Unavailable</p>
            <p className="text-muted-foreground mt-1">
              {estimate?.unavailableReason ?? 'Insufficient screen layout geometry.'}
            </p>
          </div>
        ) : (
          <>
            {/* Perspective Visual Representation (SVG) */}
            <div className="border-border/80 overflow-hidden rounded-lg border bg-zinc-950 p-3">
              <div className="mb-2 flex items-center justify-between text-[11px]">
                <span className="font-mono font-bold text-zinc-100">Seat {seat.seatLabel}</span>
                <span className="text-muted-foreground">
                  {seat.sectionName} · Row {seat.rowLabel}
                </span>
              </div>

              <svg
                viewBox="0 0 240 120"
                role="img"
                aria-label={`Approximate perspective view from seat ${seat.seatLabel}`}
                className="h-32 w-full"
              >
                <defs>
                  <linearGradient id="pov-cone" x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#e11d48" stopOpacity="0.06" />
                  </linearGradient>
                </defs>

                {/* Subtle perspective auditorium walls */}
                <path
                  d="M 24 14 L 216 14 L 234 114 L 6 114 Z"
                  fill="#09090b"
                  stroke="#27272a"
                  strokeWidth="1"
                />

                {(() => {
                  const centerX = 120 - estimate.horizontalOffsetNormalized * 34;
                  const screenHalfW = Math.round(92 * estimate.screenPreviewWidthRatio);
                  const skewY = estimate.horizontalOffsetNormalized * 7;
                  const leftX = centerX - screenHalfW;
                  const rightX = centerX + screenHalfW;
                  const leftTopY = 20 - skewY;
                  const rightTopY = 20 + skewY;
                  const screenHeightPx = Math.round(28 * estimate.screenPreviewWidthRatio);
                  const viewerX = 120 + estimate.horizontalOffsetNormalized * 52;
                  const viewerY = 74 + estimate.relativeDistanceRatio * 30;

                  return (
                    <>
                      {/* Sightline cone */}
                      <polygon
                        points={`${leftX},${leftTopY + screenHeightPx} ${rightX},${rightTopY + screenHeightPx} ${viewerX},${viewerY}`}
                        fill="url(#pov-cone)"
                      />

                      {/* Simulated Perspective Screen Plane */}
                      <polygon
                        points={`${leftX},${leftTopY} ${rightX},${rightTopY} ${rightX},${rightTopY + screenHeightPx} ${leftX},${leftTopY + screenHeightPx}`}
                        fill="#082f49"
                        stroke="#38bdf8"
                        strokeWidth="1.6"
                      />
                      <text
                        x={centerX}
                        y={(leftTopY + rightTopY) / 2 + screenHeightPx / 2 + 3}
                        textAnchor="middle"
                        fontSize="8.5"
                        fontWeight="700"
                        fill="#bae6fd"
                      >
                        SCREEN
                      </text>

                      {/* Relative seat dot */}
                      <circle
                        cx={viewerX}
                        cy={viewerY}
                        r="4.2"
                        fill="#e11d48"
                        stroke="#fecdd3"
                        strokeWidth="1.2"
                      />
                    </>
                  );
                })()}
              </svg>
            </div>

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
              <div className="border-border/70 bg-background/50 rounded-md border p-2">
                <p className="text-muted-foreground flex items-center gap-1 text-[10px] uppercase">
                  <Compass className="h-3 w-3" aria-hidden="true" />
                  Horizontal Angle
                </p>
                <p className="mt-0.5 font-mono font-semibold">
                  {estimate.horizontalAngleDegrees !== null
                    ? `${estimate.horizontalAngleDegrees}° (${estimate.horizontalDirection})`
                    : estimate.horizontalDirection}
                </p>
              </div>

              <div className="border-border/70 bg-background/50 rounded-md border p-2">
                <p className="text-muted-foreground text-[10px] uppercase">
                  {estimate.hasPhysicalScale ? 'Est. Distance' : 'Hall Depth'}
                </p>
                <p className="mt-0.5 font-mono font-semibold">
                  {estimate.hasPhysicalScale && estimate.estimatedDistanceMeters !== null
                    ? `${estimate.estimatedDistanceMeters} m`
                    : `${Math.round(estimate.relativeDistanceRatio * 100)}% back`}
                </p>
              </div>

              {estimate.screenCoverageAngleDegrees !== null ? (
                <div className="border-border/70 bg-background/50 rounded-md border p-2">
                  <p className="text-muted-foreground text-[10px] uppercase">Screen Coverage</p>
                  <p className="mt-0.5 font-mono font-semibold">
                    ~{estimate.screenCoverageAngleDegrees}° FOV
                  </p>
                </div>
              ) : null}

              {estimate.verticalAngleDegrees !== null ? (
                <div className="border-border/70 bg-background/50 rounded-md border p-2">
                  <p className="text-muted-foreground text-[10px] uppercase">Vertical Elevation</p>
                  <p className="mt-0.5 font-mono font-semibold">
                    ~{estimate.verticalAngleDegrees}°
                  </p>
                </div>
              ) : null}
            </div>

            {!estimate.hasPhysicalScale ? (
              <p className="text-muted-foreground text-[11px]">
                Depth and coverage are relative geometric estimates (layout uses normalized stage
                units).
              </p>
            ) : null}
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
