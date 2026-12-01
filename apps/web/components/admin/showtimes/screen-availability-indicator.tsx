'use client';

import type { ShowtimeAvailabilityCheckDto } from '@scenovix/shared';
import { AlertTriangle, CheckCircle2, Clock, Layers, ShieldCheck, XCircle } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function ScreenAvailabilityIndicator({
  availability,
  isLoading,
}: {
  availability?: ShowtimeAvailabilityCheckDto;
  isLoading: boolean;
}) {
  if (isLoading) {
    return (
      <Card>
        <CardContent className="text-muted-foreground py-6 text-sm">
          Validating screen availability, turnaround window, and layout snapshot...
        </CardContent>
      </Card>
    );
  }

  if (!availability) {
    return (
      <Card className="border-dashed">
        <CardContent className="text-muted-foreground py-6 text-sm">
          Select movie, branch, cinema, screen, date, and start time to run real-time backend
          conflict and layout verification.
        </CardContent>
      </Card>
    );
  }

  const ready = availability.isAvailable;

  return (
    <Card
      className={
        ready ? 'border-emerald-500/40 bg-emerald-500/5' : 'border-rose-500/40 bg-rose-500/5'
      }
    >
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            {ready ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
            ) : (
              <XCircle className="h-5 w-5 text-rose-400" />
            )}
            <span>
              {ready
                ? 'Screen Available & Ready to Schedule'
                : 'Scheduling Blocked or Conflict Detected'}
            </span>
          </CardTitle>
          <Badge variant="outline" className="font-mono text-xs">
            {availability.branch.timezone}
          </Badge>
        </div>
        <CardDescription>
          Authoritative backend check across branch status, movie assignment, published seat layout
          version, and overlap/turnaround buffer.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-4 text-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="bg-background/70 rounded-lg border p-3 text-xs">
            <p className="text-muted-foreground">Branch & Cinema</p>
            <p className="mt-0.5 font-semibold">
              {availability.branch.name} · {availability.cinema.name}
            </p>
            <p className="text-muted-foreground">
              Status: {availability.branch.status} / {availability.cinema.status}
            </p>
          </div>

          <div className="bg-background/70 rounded-lg border p-3 text-xs">
            <p className="text-muted-foreground">Branch Movie Assignment</p>
            <p className="mt-0.5 font-semibold">
              {availability.branch.movieAssigned ? 'Assigned & Eligible' : 'Not Assigned'}
            </p>
            <p className="text-muted-foreground">
              Movie: {availability.movie.status} · Branch:{' '}
              {availability.branch.branchMovieStatus ?? 'NONE'}
            </p>
          </div>

          <div className="bg-background/70 rounded-lg border p-3 text-xs">
            <p className="text-muted-foreground flex items-center gap-1">
              <Layers className="h-3.5 w-3.5" />
              Published Layout Snapshot
            </p>
            {availability.publishedLayoutVersion ? (
              <>
                <p className="mt-0.5 font-semibold">
                  v{availability.publishedLayoutVersion.versionNumber} ·{' '}
                  {availability.publishedLayoutVersion.name}
                </p>
                <p className="text-muted-foreground">
                  {availability.publishedLayoutVersion.totalCapacity} seats (Immutable)
                </p>
              </>
            ) : (
              <p className="mt-0.5 font-semibold text-rose-400">No Published Layout</p>
            )}
          </div>

          <div className="bg-background/70 rounded-lg border p-3 text-xs">
            <p className="text-muted-foreground flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" />
              Screening + Turnaround
            </p>
            {availability.computedWindow ? (
              <>
                <p className="mt-0.5 font-semibold">
                  {availability.computedWindow.localStartTime} –{' '}
                  {availability.computedWindow.localEndTime}
                </p>
                <p className="text-muted-foreground">
                  +{availability.computedWindow.turnaroundMinutes} min turnaround buffer
                </p>
              </>
            ) : (
              <p className="text-muted-foreground mt-0.5">Select date & start time</p>
            )}
          </div>
        </div>

        {availability.reasons.length > 0 ? (
          <div className="bg-background/80 space-y-1.5 rounded-lg border border-rose-500/40 p-3 text-xs text-rose-300">
            <p className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="h-4 w-4" />
              Validation Issues
            </p>
            <ul className="list-disc space-y-1 pl-5">
              {availability.reasons.map((reason, idx) => (
                <li key={idx}>{reason}</li>
              ))}
            </ul>
          </div>
        ) : null}

        {availability.conflicts.length > 0 ? (
          <div className="bg-background/80 space-y-2 rounded-lg border border-rose-500/40 p-3 text-xs">
            <p className="font-semibold text-rose-300">
              Conflicting Screenings on {availability.screen.name}:
            </p>
            <div className="space-y-1.5">
              {availability.conflicts.map((conflict) => (
                <div
                  key={conflict.showtimeId}
                  className="border-border/60 flex items-center justify-between rounded border px-2.5 py-1.5"
                >
                  <span className="font-medium">{conflict.movieTitle}</span>
                  <span className="font-mono">
                    {conflict.localStartTime} – {conflict.localTurnaroundEndsTime} (incl. cleanup)
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : ready ? (
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-300">
            <ShieldCheck className="h-4 w-4" />
            <span>Zero conflicting screenings detected; snapshot lock verified.</span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
