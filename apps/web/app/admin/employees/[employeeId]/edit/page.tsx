'use client';

import {
  type AdminBranchSummaryDto,
  type AdminEmployeeDetailDto,
  EMPLOYEE_ROLE_CODES,
  RoleCode,
} from '@scenovix/shared';
import { ArrowLeft, KeyRound, Loader2, Plus, Save, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { EmptyStateCard } from '@/components/admin/status-badges';
import { PasswordInput } from '@/components/auth/password-input';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import {
  useAdminBranches,
  useAdminEmployee,
  useResetEmployeePassword,
  useUpdateEmployee,
  useUpdateEmployeeBranchAssignments,
  useUpdateEmployeeRoles,
} from '@/hooks/use-admin';
import { ApiClientError } from '@/lib/api-client';

interface AssignmentDraft {
  branchId: string;
  employeeCode: string;
  jobTitle: string;
}

function EditEmployeeForms({
  employee,
  availableBranches,
}: {
  employee: AdminEmployeeDetailDto;
  availableBranches: AdminBranchSummaryDto[];
}) {
  const { toast } = useToast();
  const updateProfileMutation = useUpdateEmployee(employee.id);
  const updateAssignmentsMutation = useUpdateEmployeeBranchAssignments(employee.id);
  const updateRolesMutation = useUpdateEmployeeRoles(employee.id);
  const resetPasswordMutation = useResetEmployeePassword(employee.id);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordReason, setPasswordReason] = useState('');

  const [fullName, setFullName] = useState(employee.fullName);
  const [phone, setPhone] = useState(employee.phone ?? '');
  const [jobTitle, setJobTitle] = useState(employee.branches[0]?.jobTitle ?? '');
  const [assignments, setAssignments] = useState<AssignmentDraft[]>(
    employee.branches.map((b) => ({
      branchId: b.branchId,
      employeeCode: b.employeeCode,
      jobTitle: b.jobTitle ?? '',
    })),
  );
  const [roleBranchId, setRoleBranchId] = useState(employee.branches[0]?.branchId ?? '');
  const [selectedRoleCode, setSelectedRoleCode] = useState<RoleCode>(
    employee.roles.find((r) => EMPLOYEE_ROLE_CODES.includes(r)) ?? RoleCode.Cashier,
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateProfileMutation.mutateAsync({
        fullName,
        phone,
        jobTitle,
      });
      toast({
        title: 'Employee profile saved',
        description: 'Basic contact and job details updated.',
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Update failed',
        description: error instanceof ApiClientError ? error.message : 'Unable to save details.',
        variant: 'error',
      });
    }
  };

  const handleSaveAssignments = async () => {
    try {
      await updateAssignmentsMutation.mutateAsync({
        assignments: assignments.map((a) => ({
          branchId: a.branchId,
          employeeCode: a.employeeCode.trim().toUpperCase(),
          jobTitle: a.jobTitle.trim() || undefined,
        })),
      });
      toast({
        title: 'Branch assignments saved',
        description: 'Staff branch access has been updated.',
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Branch reassignment failed',
        description:
          error instanceof ApiClientError ? error.message : 'Check branch IDs and employee codes.',
        variant: 'error',
      });
    }
  };

  const handleSaveRoles = async () => {
    if (!roleBranchId) {
      toast({
        title: 'Select a branch first',
        description: 'Employee roles are scoped per assigned branch.',
        variant: 'error',
      });
      return;
    }

    try {
      await updateRolesMutation.mutateAsync({
        branchId: roleBranchId,
        roleCodes: [selectedRoleCode],
      });
      toast({
        title: 'Branch role updated',
        description: `Assigned ${selectedRoleCode} for the selected branch.`,
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Role assignment failed',
        description: error instanceof ApiClientError ? error.message : 'Unable to update role.',
        variant: 'error',
      });
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={(e) => void handleSaveProfile(e)}>
        <Card>
          <CardHeader>
            <CardTitle className="text-base">1. Basic Profile</CardTitle>
            <CardDescription>Update display name, phone, and primary job title.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="edit-emp-name">Full Name</Label>
              <Input
                id="edit-emp-name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-emp-phone">Phone</Label>
              <Input id="edit-emp-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-emp-title">Job Title</Label>
              <Input
                id="edit-emp-title"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
              />
            </div>
            <div className="flex justify-end sm:col-span-3">
              <Button type="submit" size="sm" disabled={updateProfileMutation.isPending}>
                <Save className="h-4 w-4" />
                {updateProfileMutation.isPending ? 'Saving...' : 'Save Basic Profile'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </form>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-base">2. Branch Assignments</CardTitle>
            <CardDescription>
              Transfer or assign this employee across active cinema branches.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              setAssignments((prev) => [
                ...prev,
                {
                  branchId: availableBranches[0]?.id ?? '',
                  employeeCode: '',
                  jobTitle: '',
                },
              ])
            }
          >
            <Plus className="h-4 w-4" />
            Add Branch
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          {assignments.map((row, idx) => (
            <div
              key={`${row.branchId}-${idx}`}
              className="border-border/70 grid items-end gap-3 rounded-xl border p-4 sm:grid-cols-4"
            >
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Branch</Label>
                <Select
                  value={row.branchId}
                  onChange={(e) =>
                    setAssignments((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, branchId: e.target.value } : item,
                      ),
                    )
                  }
                >
                  <option value="">Select branch...</option>
                  {availableBranches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label>Employee ID</Label>
                <Input
                  className="font-mono uppercase"
                  value={row.employeeCode}
                  onChange={(e) =>
                    setAssignments((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, employeeCode: e.target.value } : item,
                      ),
                    )
                  }
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="flex-1 space-y-1.5">
                  <Label>Role Title</Label>
                  <Input
                    value={row.jobTitle}
                    onChange={(e) =>
                      setAssignments((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, jobTitle: e.target.value } : item,
                        ),
                      )
                    }
                  />
                </div>
                {assignments.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    aria-label="Remove branch assignment"
                    onClick={() => setAssignments((prev) => prev.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="text-destructive h-4 w-4" />
                  </Button>
                ) : null}
              </div>
            </div>
          ))}

          <div className="flex justify-end">
            <Button
              type="button"
              size="sm"
              disabled={updateAssignmentsMutation.isPending || assignments.length === 0}
              onClick={() => void handleSaveAssignments()}
            >
              <Save className="h-4 w-4" />
              {updateAssignmentsMutation.isPending ? 'Saving...' : 'Save Branch Assignments'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">3. Branch Role Scope</CardTitle>
          <CardDescription>
            Assign the employee operational role for a specific assigned branch.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid items-end gap-4 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="role-branch-select">Assigned Branch</Label>
            <Select
              id="role-branch-select"
              value={roleBranchId}
              onChange={(e) => setRoleBranchId(e.target.value)}
            >
              {employee.branches.map((b) => (
                <option key={b.branchId} value={b.branchId}>
                  {b.branchName} ({b.branchCode})
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="role-code-select">Staff Role</Label>
            <Select
              id="role-code-select"
              value={selectedRoleCode}
              onChange={(e) => setSelectedRoleCode(e.target.value as RoleCode)}
            >
              {EMPLOYEE_ROLE_CODES.map((code) => (
                <option key={code} value={code}>
                  {code.replaceAll('_', ' ')}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Button
              type="button"
              size="sm"
              disabled={updateRolesMutation.isPending}
              onClick={() => void handleSaveRoles()}
            >
              <Save className="h-4 w-4" />
              {updateRolesMutation.isPending ? 'Updating...' : 'Apply Branch Role'}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Branch Account Password Control</CardTitle>
          <CardDescription>
            Change this branch manager/staff password anytime as Super Admin without needing their
            old password.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (newPassword !== confirmPassword) {
                toast({
                  title: 'Passwords do not match',
                  description: 'New password and confirmation must match.',
                  variant: 'error',
                });
                return;
              }
              try {
                await resetPasswordMutation.mutateAsync({
                  newPassword,
                  reason: passwordReason.trim() || undefined,
                  revokeSessions: true,
                });
                toast({
                  title: 'Password updated',
                  description: 'Branch staff password updated and existing sessions revoked.',
                  variant: 'success',
                });
                setNewPassword('');
                setConfirmPassword('');
                setPasswordReason('');
              } catch (error) {
                toast({
                  title: 'Password reset failed',
                  description:
                    error instanceof ApiClientError
                      ? error.message
                      : 'Password must include uppercase, lowercase, number, and symbol.',
                  variant: 'error',
                });
              }
            }}
            className="grid gap-4 sm:grid-cols-2"
          >
            <div className="space-y-1.5">
              <Label htmlFor="edit-emp-new-password">New Password</Label>
              <PasswordInput
                id="edit-emp-new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 8 chars (A-Z, a-z, 0-9, symbol)"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="edit-emp-confirm-password">Confirm New Password</Label>
              <PasswordInput
                id="edit-emp-confirm-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                required
              />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="edit-emp-password-reason">Audit Reason (Optional)</Label>
              <Input
                id="edit-emp-password-reason"
                value={passwordReason}
                onChange={(e) => setPasswordReason(e.target.value)}
                placeholder="Admin reset without old password..."
              />
            </div>
            <div className="sm:col-span-2">
              <Button type="submit" size="sm" disabled={resetPasswordMutation.isPending}>
                <KeyRound className="h-4 w-4" />
                {resetPasswordMutation.isPending ? 'Updating...' : 'Update Branch Password'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminEditEmployeePage() {
  const params = useParams<{ employeeId: string }>();
  const employeeId = params?.employeeId ?? '';

  const employeeQuery = useAdminEmployee(employeeId);
  const branchesQuery = useAdminBranches({ page: 1, limit: 100 });
  const availableBranches = (branchesQuery.data?.items ?? []).filter(
    (b) => b.status !== 'ARCHIVED',
  );

  return (
    <AdminShell
      title={employeeQuery.data ? `Edit ${employeeQuery.data.fullName}` : 'Edit Employee'}
      subtitle="Update profile details, reassign branches, and manage branch-scoped roles."
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href={employeeId ? `/admin/employees/${employeeId}` : '/admin/employees'}>
            <ArrowLeft className="h-4 w-4" />
            Back to Profile
          </Link>
        </Button>
      }
    >
      {employeeQuery.isLoading ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-20 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Loading employee details...</span>
        </div>
      ) : employeeQuery.isError || !employeeQuery.data ? (
        <EmptyStateCard
          title="Employee not found"
          description={employeeQuery.error?.message || 'Unable to load employee profile.'}
        />
      ) : (
        <EditEmployeeForms
          key={`${employeeQuery.data.id}-${employeeQuery.data.updatedAt}`}
          employee={employeeQuery.data}
          availableBranches={availableBranches}
        />
      )}
    </AdminShell>
  );
}
