'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  type CreateEmployeeInput,
  createEmployeeSchema,
  EMPLOYEE_ROLE_CODES,
  RoleCode,
} from '@scenovix/shared';
import { AlertCircle, ArrowLeft, Loader2, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { type Resolver, useForm } from 'react-hook-form';

import { AdminShell } from '@/components/admin/admin-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { useAdminBranches, useCreateEmployee } from '@/hooks/use-admin';
import { ApiClientError } from '@/lib/api-client';

export default function AdminNewEmployeePage() {
  const router = useRouter();
  const { toast } = useToast();
  const branchesQuery = useAdminBranches({ page: 1, limit: 100 });
  const createEmployeeMutation = useCreateEmployee();
  const [submitError, setSubmitError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CreateEmployeeInput>({
    resolver: zodResolver(createEmployeeSchema) as Resolver<CreateEmployeeInput>,
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      employeeCode: '',
      jobTitle: '',
      branchId: '',
      roleCode: RoleCode.Cashier,
      accountStatus: 'PENDING_VERIFICATION',
    },
  });

  const availableBranches = (branchesQuery.data?.items ?? []).filter(
    (b) => b.status !== 'ARCHIVED',
  );

  const onSubmit = async (values: CreateEmployeeInput) => {
    setSubmitError(null);
    try {
      const created = await createEmployeeMutation.mutateAsync({
        ...values,
        employeeCode: values.employeeCode.trim().toUpperCase(),
      });
      toast({
        title: 'Employee onboarded',
        description: `Encrypted onboarding invitation issued for ${created.email}.`,
        variant: 'success',
      });
      router.push(`/admin/employees/${created.id}`);
    } catch (error) {
      const message =
        error instanceof ApiClientError ? error.message : 'Failed to create employee account.';
      setSubmitError(message);
      toast({
        title: 'Onboarding failed',
        description: message,
        variant: 'error',
      });
    }
  };

  return (
    <AdminShell
      title="Onboard Employee"
      subtitle="Create a branch staff account with a single-use encrypted setup invitation."
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/employees">
            <ArrowLeft className="h-4 w-4" />
            Back to Employees
          </Link>
        </Button>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-3xl space-y-6">
        {submitError ? (
          <div
            role="alert"
            className="border-destructive/50 bg-destructive/10 text-destructive flex items-start gap-2.5 rounded-xl border p-4 text-sm"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Staff Account &amp; Branch Scope</CardTitle>
            <CardDescription>
              Only branch employee roles may be assigned here. Super Admin elevation is prohibited.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="emp-fullname">Full Name *</Label>
              <Input id="emp-fullname" placeholder="Rahim Uddin" {...register('fullName')} />
              {errors.fullName ? (
                <p className="text-destructive text-xs">{errors.fullName.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emp-email">Work Email *</Label>
              <Input
                id="emp-email"
                type="email"
                placeholder="rahim.pos@scenovix.com"
                {...register('email')}
              />
              {errors.email ? (
                <p className="text-destructive text-xs">{errors.email.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emp-phone">Phone Number</Label>
              <Input id="emp-phone" placeholder="+8801712345678" {...register('phone')} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emp-code">Employee ID *</Label>
              <Input
                id="emp-code"
                placeholder="POS-101"
                className="font-mono uppercase"
                {...register('employeeCode')}
              />
              {errors.employeeCode ? (
                <p className="text-destructive text-xs">{errors.employeeCode.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emp-branch">Assigned Branch *</Label>
              <Select id="emp-branch" {...register('branchId')}>
                <option value="">Select branch...</option>
                {availableBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </Select>
              {errors.branchId ? (
                <p className="text-destructive text-xs">{errors.branchId.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emp-role">Branch Role *</Label>
              <Select id="emp-role" {...register('roleCode')}>
                {EMPLOYEE_ROLE_CODES.map((code) => (
                  <option key={code} value={code}>
                    {code.replaceAll('_', ' ')}
                  </option>
                ))}
              </Select>
              {errors.roleCode ? (
                <p className="text-destructive text-xs">{errors.roleCode.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emp-job-title">Job Title</Label>
              <Input
                id="emp-job-title"
                placeholder="Senior Box Office Cashier"
                {...register('jobTitle')}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="emp-status">Account Onboarding Status</Label>
              <Select id="emp-status" {...register('accountStatus')}>
                <option value="PENDING_VERIFICATION">Invited (Pending Password Setup)</option>
                <option value="ACTIVE">Active (Awaiting Invitation Verification)</option>
              </Select>
            </div>
          </CardContent>
        </Card>

        <div className="flex items-center justify-end gap-3">
          <Button type="button" variant="outline" asChild>
            <Link href="/admin/employees">Cancel</Link>
          </Button>
          <Button type="submit" disabled={isSubmitting || createEmployeeMutation.isPending}>
            {isSubmitting || createEmployeeMutation.isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Onboarding...
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                Create Employee &amp; Issue Invite
              </>
            )}
          </Button>
        </div>
      </form>
    </AdminShell>
  );
}
