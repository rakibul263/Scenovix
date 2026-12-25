'use client';

import type { BranchStatusValue } from '@scenovix/shared';
import {
  ArrowLeft,
  Building2,
  Loader2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  ShieldAlert,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import {
  BranchStatusBadge,
  EmptyStateCard,
  formatDateTime,
  RoleBadge,
  UserStatusBadge,
} from '@/components/admin/status-badges';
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
import { useAdminBranch, useUpdateBranchStatus } from '@/hooks/use-admin';
import { ApiClientError } from '@/lib/api-client';

export default function AdminBranchDetailPage() {
  const params = useParams<{ branchId: string }>();
  const branchId = params?.branchId ?? '';
  const { toast } = useToast();

  const branchQuery = useAdminBranch(branchId);
  const statusMutation = useUpdateBranchStatus(branchId);

  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<BranchStatusValue>('ACTIVE');
  const [statusReason, setStatusReason] = useState('');

  const branch = branchQuery.data;

  const openStatusModal = (initial: BranchStatusValue) => {
    setNextStatus(initial);
    setStatusReason('');
    setStatusDialogOpen(true);
  };

  const handleConfirmStatusChange = async () => {
    try {
      await statusMutation.mutateAsync({
        status: nextStatus,
        reason: statusReason.trim() || undefined,
      });
      toast({
        title: 'Branch status updated',
        description: `Status transitioned to ${nextStatus}.`,
        variant: 'success',
      });
      setStatusDialogOpen(false);
    } catch (error) {
      toast({
        title: 'Status change failed',
        description:
          error instanceof ApiClientError ? error.message : 'Unable to update branch status.',
        variant: 'error',
      });
    }
  };

  return (
    <AdminShell
      title={branch ? branch.name : 'Branch Details'}
      subtitle={
        branch ? `${branch.code} · ${branch.city}, ${branch.country}` : 'Inspect branch profile'
      }
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/branches">
              <ArrowLeft className="h-4 w-4" />
              All Branches
            </Link>
          </Button>
          {branch ? (
            <Button size="sm" asChild>
              <Link href={`/admin/branches/${branch.id}/edit`}>
                <Pencil className="h-4 w-4" />
                Edit Branch
              </Link>
            </Button>
          ) : null}
        </div>
      }
    >
      {branchQuery.isLoading ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-20 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Loading branch profile...</span>
        </div>
      ) : branchQuery.isError || !branch ? (
        <EmptyStateCard
          icon={<Building2 className="h-8 w-8" />}
          title="Branch not found"
          description={branchQuery.error?.message || 'The requested branch does not exist.'}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-lg">{branch.name}</CardTitle>
                  <CardDescription className="font-mono">
                    {branch.code} · /{branch.slug}
                  </CardDescription>
                </div>
                <BranchStatusBadge status={branch.status} />
              </CardHeader>
              <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
                <div className="space-y-2">
                  <p className="text-muted-foreground flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>
                      {branch.address}
                      {branch.area ? `, ${branch.area}` : ''}, {branch.city}
                      {branch.stateDivision ? `, ${branch.stateDivision}` : ''}, {branch.country}
                      {branch.postalCode ? ` (${branch.postalCode})` : ''}
                    </span>
                  </p>
                  {branch.email ? (
                    <p className="text-muted-foreground flex items-center gap-2">
                      <Mail className="h-4 w-4 shrink-0" />
                      <span>{branch.email}</span>
                    </p>
                  ) : null}
                  {branch.phone ? (
                    <p className="text-muted-foreground flex items-center gap-2">
                      <Phone className="h-4 w-4 shrink-0" />
                      <span>{branch.phone}</span>
                    </p>
                  ) : null}
                </div>
                <div className="space-y-1.5 text-xs">
                  <p>
                    <span className="text-muted-foreground">Timezone:</span>{' '}
                    <span className="font-mono">{branch.timezone}</span>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Currency:</span>{' '}
                    <span className="font-mono">{branch.currency}</span>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Hours:</span>{' '}
                    <span className="font-mono">
                      {branch.openingTime.slice(0, 5)} – {branch.closingTime.slice(0, 5)}
                    </span>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Days:</span>{' '}
                    <span className="font-mono">{branch.operatingDays.join(', ')}</span>
                  </p>
                  <p>
                    <span className="text-muted-foreground">Manager:</span>{' '}
                    {branch.manager
                      ? `${branch.manager.name} (${branch.manager.email})`
                      : 'Unassigned'}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Lifecycle &amp; Metrics</CardTitle>
                <CardDescription>
                  Transition operational status safely with confirmation.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="border-border/70 rounded-lg border p-2.5">
                    <p className="text-lg font-bold">{branch.employeeCount}</p>
                    <p className="text-muted-foreground text-[11px]">Assigned Staff</p>
                  </div>
                  <div className="border-border/70 rounded-lg border p-2.5">
                    <p className="text-lg font-bold">{branch.screenCount}</p>
                    <p className="text-muted-foreground text-[11px]">Screens</p>
                  </div>
                  <div className="border-border/70 rounded-lg border p-2.5">
                    <p className="text-lg font-bold">{branch.showtimeCount}</p>
                    <p className="text-muted-foreground text-[11px]">Showtimes</p>
                  </div>
                  <div className="border-border/70 rounded-lg border p-2.5">
                    <p className="text-lg font-bold">{branch.bookingCount}</p>
                    <p className="text-muted-foreground text-[11px]">Bookings</p>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => openStatusModal(branch.status)}
                >
                  <ShieldAlert className="h-4 w-4" />
                  Change Branch Status
                </Button>
                <p className="text-muted-foreground text-[11px]">
                  Updated {formatDateTime(branch.updatedAt)}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base">Assigned Branch Staff</CardTitle>
                <CardDescription>Employees linked to this branch.</CardDescription>
              </div>
              <Button size="sm" variant="outline" asChild>
                <Link href="/admin/employees/new">Add Employee</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {branch.employees.length === 0 ? (
                <EmptyStateCard
                  icon={<Users className="h-7 w-7" />}
                  title="No staff assigned to this branch"
                  description="Assign or onboard employees to grant them access to this branch POS."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Employee ID</TableHead>
                      <TableHead>Roles</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Profile</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {branch.employees.map((emp) => (
                      <TableRow key={emp.userId}>
                        <TableCell>
                          <p className="font-medium">{emp.fullName}</p>
                          <p className="text-muted-foreground text-xs">{emp.email}</p>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{emp.employeeCode}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {emp.roles.map((r) => (
                              <RoleBadge key={r} role={r} />
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          <UserStatusBadge status={emp.accountStatus} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1.5">
                            <Button variant="outline" size="xs" asChild>
                              <Link href={`/admin/employees/${emp.userId}?resetPassword=1`}>
                                Reset Password
                              </Link>
                            </Button>
                            <Button variant="ghost" size="xs" asChild>
                              <Link href={`/admin/employees/${emp.userId}`}>View</Link>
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
                <DialogTitle>Update Branch Status</DialogTitle>
                <DialogDescription>
                  Transition {branch.name} lifecycle state. Archiving is blocked if active showtimes
                  or open bookings exist.
                </DialogDescription>
              </DialogHeader>
              <div className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="dialog-branch-status">Target Status</Label>
                  <Select
                    id="dialog-branch-status"
                    value={nextStatus}
                    onChange={(e) => setNextStatus(e.target.value as BranchStatusValue)}
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="INACTIVE">Inactive</option>
                    <option value="MAINTENANCE">Maintenance</option>
                    <option value="ARCHIVED">Archived</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dialog-branch-reason">Audit Reason (Optional)</Label>
                  <Input
                    id="dialog-branch-reason"
                    value={statusReason}
                    onChange={(e) => setStatusReason(e.target.value)}
                    placeholder="Scheduled renovation or closure..."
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
                  onClick={() => void handleConfirmStatusChange()}
                >
                  {statusMutation.isPending ? 'Updating...' : 'Confirm Status Change'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </AdminShell>
  );
}
