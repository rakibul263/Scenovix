'use client';

import type { ScreenStatusValue } from '@scenovix/shared';
import { ArrowLeft, Eye, Grid3x3, Loader2, MonitorPlay, Pencil, ShieldAlert } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import {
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
import { useToast } from '@/components/ui/toast';
import { useAdminScreen, useUpdateScreenStatus } from '@/hooks/use-cinema-layouts';
import { ApiClientError } from '@/lib/api-client';

export default function AdminScreenDetailPage() {
  const params = useParams<{ screenId: string }>();
  const screenId = params?.screenId ?? '';
  const { toast } = useToast();

  const screenQuery = useAdminScreen(screenId);
  const statusMutation = useUpdateScreenStatus(screenId);

  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<ScreenStatusValue>('ACTIVE');
  const [reason, setReason] = useState('');

  const screen = screenQuery.data;

  const handleConfirmStatus = async () => {
    try {
      await statusMutation.mutateAsync({
        status: nextStatus,
        reason: reason.trim() || undefined,
      });
      toast({
        title: 'Screen status updated',
        description: `Status changed to ${nextStatus}.`,
        variant: 'success',
      });
      setStatusDialogOpen(false);
    } catch (error) {
      toast({
        title: 'Status change failed',
        description:
          error instanceof ApiClientError ? error.message : 'Unable to update screen status.',
        variant: 'error',
      });
    }
  };

  return (
    <AdminShell
      title={screen ? screen.name : 'Screen Details'}
      subtitle={
        screen
          ? `${screen.code ?? `SCR-${screen.screenNumber}`} · ${screen.cinemaName} · ${screen.branchName}`
          : 'Inspect screen capacity and layout versions'
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/screens">
              <ArrowLeft className="h-4 w-4" />
              All Screens
            </Link>
          </Button>
          {screen ? (
            <>
              <Button variant="outline" size="sm" asChild>
                <Link href={`/admin/screens/${screen.id}/edit`}>
                  <Pencil className="h-4 w-4" />
                  Edit Screen
                </Link>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <Link href={`/admin/screens/${screen.id}/layout-preview`}>
                  <Eye className="h-4 w-4" />
                  Preview Layout
                </Link>
              </Button>
              <Button size="sm" asChild>
                <Link href={`/admin/screens/${screen.id}/layout-builder`}>
                  <Grid3x3 className="h-4 w-4" />
                  Open Layout Builder
                </Link>
              </Button>
            </>
          ) : null}
        </div>
      }
    >
      {screenQuery.isLoading ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-20 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Loading screen profile...</span>
        </div>
      ) : screenQuery.isError || !screen ? (
        <EmptyStateCard
          icon={<MonitorPlay className="h-8 w-8" />}
          title="Screen not found"
          description={screenQuery.error?.message || 'Unable to load screen details.'}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-lg">{screen.name}</CardTitle>
                  <CardDescription>
                    {formatScreenTypeLabel(screen.screenType, screen.customTypeLabel)} ·
                    Orientation: {screen.orientation.replaceAll('_', ' ')}
                  </CardDescription>
                </div>
                <ScreenStatusBadge status={screen.status} />
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <p className="text-muted-foreground">
                  {screen.description || 'No description configured for this screen.'}
                </p>
                <div className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
                  <div className="border-border/70 rounded-lg border p-2.5">
                    <p className="text-muted-foreground">Cinema</p>
                    <Link
                      href={`/admin/cinemas/${screen.cinemaId}`}
                      className="text-primary font-medium hover:underline"
                    >
                      {screen.cinemaName}
                    </Link>
                  </div>
                  <div className="border-border/70 rounded-lg border p-2.5">
                    <p className="text-muted-foreground">Branch</p>
                    <p className="font-medium">
                      {screen.branchName} ({screen.branchCode})
                    </p>
                  </div>
                  <div className="border-border/70 rounded-lg border p-2.5">
                    <p className="text-muted-foreground">Dimensions</p>
                    <p className="font-mono">
                      {screen.screenWidth}m × {screen.screenHeight}m
                    </p>
                  </div>
                  <div className="border-border/70 rounded-lg border p-2.5">
                    <p className="text-muted-foreground">Turnaround</p>
                    <p className="font-mono">{screen.defaultTurnaroundMinutes} min</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Lifecycle &amp; Versions</CardTitle>
                <CardDescription>Current layout state and status control.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div className="border-border/70 flex items-center justify-between rounded-lg border p-3">
                  <span className="text-muted-foreground">Published Layout</span>
                  {screen.currentPublishedVersion ? (
                    <Badge className="border-emerald-500/30 bg-emerald-500/15 font-mono text-emerald-300">
                      v{screen.currentPublishedVersion.versionNumber}
                    </Badge>
                  ) : (
                    <span>None</span>
                  )}
                </div>
                <div className="border-border/70 flex items-center justify-between rounded-lg border p-3">
                  <span className="text-muted-foreground">Pending Draft</span>
                  {screen.currentDraftVersion ? (
                    <Badge className="border-amber-500/30 bg-amber-500/15 font-mono text-amber-300">
                      v{screen.currentDraftVersion.versionNumber} Draft
                    </Badge>
                  ) : (
                    <span>None</span>
                  )}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setNextStatus(screen.status);
                    setReason('');
                    setStatusDialogOpen(true);
                  }}
                >
                  <ShieldAlert className="h-4 w-4" />
                  Change Screen Status
                </Button>
                <p className="text-muted-foreground text-[11px]">
                  Updated {formatDateTime(screen.updatedAt)}
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Capacity Summary derived from active sellable seats */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Calculated Screen Capacity</CardTitle>
              <CardDescription>
                Derived strictly from active sellable seats in the current published layout version.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div className="border-border/70 rounded-xl border p-3.5">
                  <p className="text-2xl font-bold">{screen.capacitySummary.totalSellableSeats}</p>
                  <p className="text-muted-foreground text-xs">Sellable Capacity</p>
                </div>
                <div className="border-border/70 rounded-xl border p-3.5">
                  <p className="text-2xl font-bold">{screen.capacitySummary.totalPhysicalSeats}</p>
                  <p className="text-muted-foreground text-xs">Total Configured Seats</p>
                </div>
                <div className="border-border/70 rounded-xl border p-3.5">
                  <p className="text-2xl font-bold">{screen.capacitySummary.accessibleSeats}</p>
                  <p className="text-muted-foreground text-xs">Accessible Seats</p>
                </div>
                <div className="border-border/70 rounded-xl border p-3.5">
                  <p className="text-2xl font-bold">{screen.capacitySummary.blockedSeats}</p>
                  <p className="text-muted-foreground text-xs">Blocked / Maintenance</p>
                </div>
                <div className="border-border/70 rounded-xl border p-3.5">
                  <p className="text-2xl font-bold">
                    {screen.capacitySummary.aisleAndElementCount}
                  </p>
                  <p className="text-muted-foreground text-xs">Aisles &amp; Non-Seat Zones</p>
                </div>
              </div>

              {screen.capacitySummary.byCategory.length === 0 ? (
                <p className="text-muted-foreground text-xs">
                  No published seat layout yet. Open the Layout Builder to design and publish a
                  seating layout.
                </p>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {screen.capacitySummary.byCategory.map((cat) => (
                    <div
                      key={cat.categoryId}
                      className="border-border/70 flex items-center justify-between rounded-lg border p-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <span
                          className="h-3.5 w-3.5 rounded-sm"
                          style={{ backgroundColor: cat.colorHex ?? '#64748b' }}
                        />
                        <div>
                          <p className="text-sm font-medium">{cat.name}</p>
                          <p className="text-muted-foreground font-mono text-[11px]">{cat.code}</p>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold">{cat.sellableCount}</span>
                    </div>
                  ))}
                </div>
              )}

              {screen.draftCapacitySummary ? (
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-xs text-amber-200">
                  Unpublished draft in progress:{' '}
                  <span className="font-mono font-semibold">
                    {screen.draftCapacitySummary.totalSellableSeats}
                  </span>{' '}
                  sellable seats prepared. Open Layout Builder to publish.
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Dialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Update Screen Status</DialogTitle>
                <DialogDescription>
                  Deactivating is blocked if scheduled or active showtimes exist on this screen.
                </DialogDescription>
              </DialogHeader>
              <div className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="dialog-screen-status">Target Status</Label>
                  <Select
                    id="dialog-screen-status"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as ScreenStatusValue)}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    <option value="MAINTENANCE">Maintenance</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dialog-screen-reason">Reason</Label>
                  <Input
                    id="dialog-screen-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Projector calibration..."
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
