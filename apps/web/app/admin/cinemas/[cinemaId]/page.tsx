'use client';

import type { CinemaStatusValue } from '@scenovix/shared';
import {
  ArrowLeft,
  Film,
  Grid3x3,
  Loader2,
  MonitorPlay,
  Pencil,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import {
  CinemaStatusBadge,
  formatScreenTypeLabel,
  ScreenStatusBadge,
} from '@/components/admin/cinema/cinema-status-badges';
import { EmptyStateCard, formatDateTime } from '@/components/admin/status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import { useAdminCinema, useUpdateCinemaStatus } from '@/hooks/use-cinema-layouts';
import { ApiClientError } from '@/lib/api-client';

export default function AdminCinemaDetailPage() {
  const params = useParams<{ cinemaId: string }>();
  const cinemaId = params?.cinemaId ?? '';
  const { toast } = useToast();
  const cinemaQuery = useAdminCinema(cinemaId);
  const statusMutation = useUpdateCinemaStatus(cinemaId);

  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<CinemaStatusValue>('ACTIVE');
  const [reason, setReason] = useState('');

  const cinema = cinemaQuery.data;

  const handleConfirmStatus = async () => {
    try {
      await statusMutation.mutateAsync({
        status: nextStatus,
        reason: reason.trim() || undefined,
      });
      toast({
        title: 'Cinema status updated',
        description: `Status transitioned to ${nextStatus}.`,
        variant: 'success',
      });
      setStatusDialogOpen(false);
    } catch (error) {
      toast({
        title: 'Status change failed',
        description:
          error instanceof ApiClientError ? error.message : 'Unable to update cinema status.',
        variant: 'error',
      });
    }
  };

  return (
    <AdminShell
      title={cinema ? cinema.name : 'Cinema Details'}
      subtitle={
        cinema
          ? `${cinema.code} · ${cinema.branchName} (${cinema.branchCode})`
          : 'Inspect screens and calculated capacity'
      }
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/cinemas">
              <ArrowLeft className="h-4 w-4" />
              All Cinemas
            </Link>
          </Button>
          {cinema ? (
            <>
              <Button variant="outline" size="sm" asChild>
                <Link href={`/admin/cinemas/${cinema.id}/edit`}>
                  <Pencil className="h-4 w-4" />
                  Edit Cinema
                </Link>
              </Button>
              <Button size="sm" asChild>
                <Link href={`/admin/screens/new?cinemaId=${cinema.id}&branchId=${cinema.branchId}`}>
                  <Plus className="h-4 w-4" />
                  Add Screen
                </Link>
              </Button>
            </>
          ) : null}
        </div>
      }
    >
      {cinemaQuery.isLoading ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-20 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Loading cinema profile...</span>
        </div>
      ) : cinemaQuery.isError || !cinema ? (
        <EmptyStateCard
          icon={<Film className="h-8 w-8" />}
          title="Cinema not found"
          description={cinemaQuery.error?.message || 'Unable to load cinema details.'}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-lg">{cinema.name}</CardTitle>
                  <CardDescription className="font-mono">
                    {cinema.code} · {cinema.locationWithinBranch || 'Main Auditorium Wing'}
                  </CardDescription>
                </div>
                <CinemaStatusBadge status={cinema.status} />
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <p className="text-muted-foreground">
                  {cinema.description || 'No additional cinema description recorded.'}
                </p>
                <div className="border-border/70 grid gap-2 border-t pt-3 text-xs sm:grid-cols-3">
                  <p>
                    <span className="text-muted-foreground">Branch:</span>{' '}
                    <Link
                      href={`/admin/branches/${cinema.branchId}`}
                      className="text-primary hover:underline"
                    >
                      {cinema.branchName} ({cinema.branchCode})
                    </Link>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Created:</span>{' '}
                    {formatDateTime(cinema.createdAt)}
                  </p>
                  <p>
                    <span className="text-muted-foreground">Updated:</span>{' '}
                    {formatDateTime(cinema.updatedAt)}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Cinema Capacity Rollup</CardTitle>
                <CardDescription>
                  Derived from active sellable seats in published screen layouts.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="border-border/70 rounded-lg border p-3">
                    <p className="text-xl font-bold">{cinema.screenCount}</p>
                    <p className="text-muted-foreground text-xs">Screens</p>
                  </div>
                  <div className="border-border/70 rounded-lg border p-3">
                    <p className="text-xl font-bold">{cinema.totalCapacity}</p>
                    <p className="text-muted-foreground text-xs">Published Seats</p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setNextStatus(cinema.status);
                    setReason('');
                    setStatusDialogOpen(true);
                  }}
                >
                  <ShieldAlert className="h-4 w-4" />
                  Change Cinema Status
                </Button>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Screens in {cinema.name}</CardTitle>
                <CardDescription>
                  Click Layout Builder to customize sections, rows, seats, aisles, and versions.
                </CardDescription>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link href={`/admin/screens/new?cinemaId=${cinema.id}&branchId=${cinema.branchId}`}>
                  <Plus className="h-4 w-4" />
                  Add Screen
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {cinema.screens.length === 0 ? (
                <EmptyStateCard
                  icon={<MonitorPlay className="h-8 w-8" />}
                  title="No screens added yet"
                  description="Add one or more auditorium screens to start configuring dynamic seat layouts."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Screen</TableHead>
                      <TableHead>Format</TableHead>
                      <TableHead>Layout State</TableHead>
                      <TableHead className="text-right">Capacity</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cinema.screens.map((scr) => (
                      <TableRow key={scr.id}>
                        <TableCell>
                          <Link
                            href={`/admin/screens/${scr.id}`}
                            className="hover:text-primary font-medium"
                          >
                            {scr.name}
                          </Link>
                          <p className="text-muted-foreground font-mono text-xs">
                            {scr.code ?? `SCR-${scr.screenNumber}`} · #{scr.screenNumber}
                          </p>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline">
                            {formatScreenTypeLabel(scr.screenType, scr.customTypeLabel)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          {scr.publishedVersionNumber ? (
                            <Badge className="border-emerald-500/30 bg-emerald-500/15 font-mono text-emerald-300">
                              v{scr.publishedVersionNumber}
                            </Badge>
                          ) : (
                            <span className="text-muted-foreground">No published layout</span>
                          )}
                          {scr.hasDraft ? (
                            <Badge className="ml-1.5 border-amber-500/30 bg-amber-500/15 text-amber-300">
                              Draft
                            </Badge>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-right font-mono font-semibold">
                          {scr.totalCapacity}
                        </TableCell>
                        <TableCell>
                          <ScreenStatusBadge status={scr.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button size="xs" asChild>
                              <Link href={`/admin/screens/${scr.id}/layout-builder`}>
                                <Grid3x3 className="h-3.5 w-3.5" />
                                Builder
                              </Link>
                            </Button>
                            <Button size="xs" variant="outline" asChild>
                              <Link href={`/admin/screens/${scr.id}`}>Details</Link>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          <Dialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Update Cinema Status</DialogTitle>
                <DialogDescription>
                  Archiving is blocked while active screens or scheduled showtimes exist.
                </DialogDescription>
              </DialogHeader>
              <div className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="dialog-cinema-status">Status</Label>
                  <Select
                    id="dialog-cinema-status"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as CinemaStatusValue)}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    <option value="MAINTENANCE">Maintenance</option>
                    <option value="ARCHIVED">Archived</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dialog-cinema-reason">Audit Reason</Label>
                  <Input
                    id="dialog-cinema-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Auditorium renovation..."
                  />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setStatusDialogOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={statusMutation.isPending}
                  onClick={() => void handleConfirmStatus()}
                >
                  {statusMutation.isPending ? 'Updating...' : 'Apply Status'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </AdminShell>
  );
}
