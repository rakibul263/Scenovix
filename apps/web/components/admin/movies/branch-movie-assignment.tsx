'use client';

import type { BranchMovieStatusValue } from '@scenovix/shared';
import { AlertTriangle, Building2, Save } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useMovieBranches, useUpdateMovieBranches } from '@/hooks/use-movies-showtimes';

import { BranchMovieStatusBadge } from './movie-status-badge';

interface DraftBranchState {
  branchId: string;
  assigned: boolean;
  branchStatus: BranchMovieStatusValue;
  availableFrom: string;
  availableUntil: string;
}

function isoToLocalInput(iso?: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 10);
}

export function BranchMovieAssignment({ movieId }: { movieId: string }) {
  const { toast } = useToast();
  const query = useMovieBranches(movieId);
  const updateMutation = useUpdateMovieBranches(movieId);
  const [draftOverrides, setDraftOverrides] = useState<Record<string, DraftBranchState>>({});

  if (query.isLoading || !query.data) {
    return (
      <Card>
        <CardContent className="text-muted-foreground py-10 text-center text-sm">
          Loading branch availability matrix...
        </CardContent>
      </Card>
    );
  }

  const getRowState = (row: (typeof query.data.branches)[number]): DraftBranchState =>
    draftOverrides[row.branchId] ?? {
      branchId: row.branchId,
      assigned: row.assigned,
      branchStatus: row.assignment?.branchStatus ?? (row.assigned ? 'PUBLISHED' : 'DRAFT'),
      availableFrom: isoToLocalInput(row.assignment?.availableFrom),
      availableUntil: isoToLocalInput(row.assignment?.availableUntil),
    };

  const updateRow = (
    row: (typeof query.data.branches)[number],
    patch: Partial<DraftBranchState>,
  ) => {
    const current = getRowState(row);
    setDraftOverrides((prev) => ({
      ...prev,
      [row.branchId]: {
        ...current,
        ...patch,
      },
    }));
  };

  const handleSave = async () => {
    const assignments = query.data.branches.map((row) => {
      const item = getRowState(row);
      const branchStatus: BranchMovieStatusValue = item.assigned
        ? item.branchStatus === 'ENDED'
          ? 'PUBLISHED'
          : item.branchStatus
        : 'ENDED';
      return {
        branchId: item.branchId,
        isAvailable: item.assigned,
        branchStatus,
        availableFrom: item.availableFrom ? `${item.availableFrom}T00:00:00.000Z` : undefined,
        availableUntil: item.availableUntil ? `${item.availableUntil}T23:59:59.000Z` : undefined,
      };
    });

    try {
      await updateMutation.mutateAsync({ assignments });
      toast({
        variant: 'success',
        title: 'Branch availability saved',
        description: `Updated regional distribution rules for ${query.data.movieTitle}.`,
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Failed to save assignments',
        description:
          error instanceof Error ? error.message : 'Unable to save branch movie availability.',
      });
    }
  };

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Building2 className="text-primary h-4 w-4" />
            Branch Distribution & Availability Dates
          </CardTitle>
          <CardDescription>
            Control exactly which cinema branches can schedule or display{' '}
            <strong>{query.data.movieTitle}</strong>. Disabling future availability never deletes
            historical showtimes.
          </CardDescription>
        </div>
        <Button type="button" onClick={() => void handleSave()} disabled={updateMutation.isPending}>
          <Save className="h-4 w-4" />
          {updateMutation.isPending ? 'Saving...' : 'Save Branch Assignments'}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Movies must be assigned and published to an ACTIVE branch before administrators can
            schedule showtimes there. Historical showtime logs are preserved if you end future
            availability.
          </span>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {query.data.branches.map((branch) => {
            const state = getRowState(branch);

            return (
              <div
                key={branch.branchId}
                className="border-border/80 bg-background/60 space-y-3 rounded-xl border p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold">{branch.branchName}</h3>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {branch.branchCode}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground text-xs">
                      Timezone: {branch.timezone} · Status: {branch.branchLifecycleStatus}
                    </p>
                  </div>
                  <BranchMovieStatusBadge status={state.branchStatus} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3 py-2">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={state.assigned}
                      onChange={(e) =>
                        updateRow(branch, {
                          assigned: e.target.checked,
                          branchStatus: e.target.checked ? 'PUBLISHED' : 'ENDED',
                        })
                      }
                      className="accent-primary h-4 w-4"
                    />
                    <span>Available at this branch</span>
                  </label>

                  <span className="text-muted-foreground text-xs">
                    {branch.showtimeCount} total showtime(s) · {branch.upcomingShowtimeCount}{' '}
                    upcoming/active
                  </span>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="space-y-1">
                    <Label>Branch Status</Label>
                    <select
                      aria-label={`Publication status for ${branch.branchName}`}
                      value={state.branchStatus}
                      disabled={!state.assigned}
                      onChange={(e) =>
                        updateRow(branch, {
                          branchStatus: e.target.value as BranchMovieStatusValue,
                        })
                      }
                      className="border-input bg-background h-9 w-full rounded-md border px-2 text-sm"
                    >
                      <option value="DRAFT">DRAFT</option>
                      <option value="PUBLISHED">PUBLISHED</option>
                      <option value="PAUSED">PAUSED</option>
                      <option value="ENDED">ENDED</option>
                    </select>
                  </div>

                  <div className="space-y-1">
                    <Label>Available From</Label>
                    <Input
                      type="date"
                      disabled={!state.assigned}
                      value={state.availableFrom}
                      onChange={(e) => updateRow(branch, { availableFrom: e.target.value })}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label>Available Until</Label>
                    <Input
                      type="date"
                      disabled={!state.assigned}
                      value={state.availableUntil}
                      onChange={(e) => updateRow(branch, { availableUntil: e.target.value })}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
