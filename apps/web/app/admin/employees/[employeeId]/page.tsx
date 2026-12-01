'use client';

import {
  Activity,
  ArrowLeft,
  Building2,
  Loader2,
  Mail,
  Pencil,
  Phone,
  ShieldAlert,
  UserCheck,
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
import { useToast } from '@/components/ui/toast';
import { useAdminEmployee, useUpdateEmployeeStatus } from '@/hooks/use-admin';
import { ApiClientError } from '@/lib/api-client';

export default function AdminEmployeeDetailPage() {
  const params = useParams<{ employeeId: string }>();
  const employeeId = params?.employeeId ?? '';
  const { toast } = useToast();

  const employeeQuery = useAdminEmployee(employeeId);
  const statusMutation = useUpdateEmployeeStatus(employeeId);

  const [statusDialogOpen, setStatusDialogOpen] = useState(false);
  const [nextStatus, setNextStatus] = useState<'ACTIVE' | 'INACTIVE' | 'SUSPENDED'>('INACTIVE');
  const [reason, setReason] = useState('');

  const employee = employeeQuery.data;

  const handleStatusConfirm = async () => {
    try {
      await statusMutation.mutateAsync({
        status: nextStatus,
        reason: reason.trim() || undefined,
      });
      toast({
        title: 'Employee status updated',
        description: `Account status is now ${nextStatus}. Active sessions have been updated accordingly.`,
        variant: 'success',
      });
      setStatusDialogOpen(false);
    } catch (error) {
      toast({
        title: 'Failed to update status',
        description:
          error instanceof ApiClientError ? error.message : 'Unable to change employee status.',
        variant: 'error',
      });
    }
  };

  return (
    <AdminShell
      title={employee ? employee.fullName : 'Employee Profile'}
      subtitle={employee?.email ?? 'Inspect staff assignments, roles, and activity'}
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/employees">
              <ArrowLeft className="h-4 w-4" />
              All Employees
            </Link>
          </Button>
          {employee ? (
            <Button size="sm" asChild>
              <Link href={`/admin/employees/${employee.id}/edit`}>
                <Pencil className="h-4 w-4" />
                Edit &amp; Assignments
              </Link>
            </Button>
          ) : null}
        </div>
      }
    >
      {employeeQuery.isLoading ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-20 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Loading employee record...</span>
        </div>
      ) : employeeQuery.isError || !employee ? (
        <EmptyStateCard
          title="Employee not found"
          description={employeeQuery.error?.message || 'Unable to locate this staff member.'}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex flex-row items-start justify-between gap-4">
                <div>
                  <CardTitle className="text-lg">{employee.fullName}</CardTitle>
                  <CardDescription>{employee.email}</CardDescription>
                </div>
                <UserStatusBadge status={employee.status} />
              </CardHeader>
              <CardContent className="space-y-4 text-sm">
                <div className="grid gap-3 sm:grid-cols-2">
                  <p className="text-muted-foreground flex items-center gap-2">
                    <Mail className="h-4 w-4 shrink-0" />
                    <span>{employee.email || '—'}</span>
                  </p>
                  <p className="text-muted-foreground flex items-center gap-2">
                    <Phone className="h-4 w-4 shrink-0" />
                    <span>{employee.phone || 'No phone provided'}</span>
                  </p>
                </div>

                <div>
                  <p className="text-muted-foreground mb-2 text-xs font-medium uppercase">
                    Assigned Roles
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {employee.roles.map((r) => (
                      <RoleBadge key={r} role={r} />
                    ))}
                  </div>
                </div>

                <div className="border-border/70 grid gap-2 border-t pt-3 text-xs sm:grid-cols-3">
                  <div>
                    <span className="text-muted-foreground">Created:</span>{' '}
                    {formatDateTime(employee.createdAt)}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Last Login:</span>{' '}
                    {formatDateTime(employee.lastLoginAt)}
                  </div>
                  <div>
                    <span className="text-muted-foreground">Email Verified:</span>{' '}
                    {formatDateTime(employee.emailVerifiedAt)}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Security &amp; Onboarding</CardTitle>
                <CardDescription>Control session access and invitation state.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {employee.pendingInvitation ? (
                  <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-3 text-xs">
                    <p className="flex items-center gap-1.5 font-semibold text-sky-300">
                      <UserCheck className="h-4 w-4" />
                      Pending Onboarding Invitation
                    </p>
                    <p className="text-muted-foreground mt-1">
                      Expires {formatDateTime(employee.pendingInvitation.expiresAt)}
                    </p>
                  </div>
                ) : (
                  <div className="border-border/70 rounded-lg border p-3 text-xs">
                    <p className="font-medium">No active unconsumed invite</p>
                    <p className="text-muted-foreground mt-0.5">
                      Account onboarding completed or invitation expired.
                    </p>
                  </div>
                )}

                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    setNextStatus(employee.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE');
                    setReason('');
                    setStatusDialogOpen(true);
                  }}
                >
                  <ShieldAlert className="h-4 w-4" />
                  {employee.status === 'ACTIVE' ? 'Deactivate / Suspend' : 'Change Account Status'}
                </Button>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Branch Assignments</CardTitle>
              <CardDescription>Cinemas where this employee has operational access.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {employee.branches.length === 0 ? (
                <p className="text-muted-foreground text-xs">No active branch assignments.</p>
              ) : (
                employee.branches.map((branch) => (
                  <Link
                    key={branch.branchId}
                    href={`/admin/branches/${branch.branchId}`}
                    className="border-border/70 hover:bg-muted/40 flex items-center justify-between rounded-xl border p-4 transition-colors"
                  >
                    <div>
                      <p className="flex items-center gap-2 text-sm font-semibold">
                        <Building2 className="text-primary h-4 w-4" />
                        {branch.branchName}
                      </p>
                      <p className="text-muted-foreground mt-1 font-mono text-xs">
                        {branch.branchCode} · ID: {branch.employeeCode}
                      </p>
                      {branch.jobTitle ? (
                        <p className="text-muted-foreground text-xs">{branch.jobTitle}</p>
                      ) : null}
                    </div>
                    <BranchStatusBadge status={branch.branchStatus} />
                  </Link>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Recent Employee Audit Trail</CardTitle>
              <CardDescription>Actions involving this staff member.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {employee.recentActivities.length === 0 ? (
                <p className="text-muted-foreground text-xs">No recorded activity yet.</p>
              ) : (
                employee.recentActivities.map((log) => (
                  <div
                    key={log.id}
                    className="border-border/70 flex items-start justify-between gap-3 rounded-lg border p-3"
                  >
                    <div className="flex items-start gap-2.5">
                      <Activity className="text-primary mt-0.5 h-4 w-4 shrink-0" />
                      <div>
                        <p className="font-mono text-xs font-semibold">{log.action}</p>
                        <p className="text-muted-foreground text-xs">
                          By {log.actorName || log.actorEmail || 'System'}
                          {log.branchName ? ` · ${log.branchName}` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="text-muted-foreground text-xs">
                      {formatDateTime(log.createdAt)}
                    </span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Dialog open={statusDialogOpen} onOpenChange={setStatusDialogOpen}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Update Employee Status</DialogTitle>
                <DialogDescription>
                  Deactivating or suspending an account immediately invalidates active JWT and
                  refresh sessions.
                </DialogDescription>
              </DialogHeader>
              <div className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="emp-status-select">Target Status</Label>
                  <Select
                    id="emp-status-select"
                    value={nextStatus}
                    onChange={(e) =>
                      setNextStatus(e.target.value as 'ACTIVE' | 'INACTIVE' | 'SUSPENDED')
                    }
                  >
                    <option value="ACTIVE">Active</option>
                    <option value="SUSPENDED">Suspended</option>
                    <option value="INACTIVE">Inactive (Revoke All Sessions)</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="emp-status-reason">Audit Reason</Label>
                  <Input
                    id="emp-status-reason"
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Contract ended, temporary suspension, or reinstatement..."
                  />
                </div>
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setStatusDialogOpen(false)}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant={nextStatus === 'ACTIVE' ? 'default' : 'destructive'}
                  disabled={statusMutation.isPending}
                  onClick={() => void handleStatusConfirm()}
                >
                  {statusMutation.isPending ? 'Updating...' : 'Apply Status Change'}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      )}
    </AdminShell>
  );
}
