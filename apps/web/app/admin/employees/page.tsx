'use client';

import { EMPLOYEE_ROLE_CODES, type RoleCode, type UserStatusValue } from '@scenovix/shared';
import { Eye, Loader2, Pencil, Plus, Search, Users } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import {
  EmptyStateCard,
  PaginationControls,
  RoleBadge,
  UserStatusBadge,
} from '@/components/admin/status-badges';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAdminBranches, useAdminEmployees } from '@/hooks/use-admin';

export default function AdminEmployeesListPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [branchId, setBranchId] = useState('');
  const [roleCode, setRoleCode] = useState<RoleCode | ''>('');
  const [status, setStatus] = useState<UserStatusValue | ''>('');

  const branchesQuery = useAdminBranches({ page: 1, limit: 100 });
  const employeesQuery = useAdminEmployees({
    page,
    limit: 10,
    search,
    branchId: branchId || undefined,
    roleCode,
    status,
  });

  const data = employeesQuery.data;

  return (
    <AdminShell
      title="Employee Management"
      subtitle="Onboard staff, manage branch assignments, enforce role scopes, and audit account status."
      actions={
        <Button size="sm" asChild>
          <Link href="/admin/employees/new">
            <Plus className="h-4 w-4" />
            Add Employee
          </Link>
        </Button>
      }
    >
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Filter Staff Directory</CardTitle>
            <CardDescription>
              Search by name, email, or employee ID and filter by assigned branch, role, or account
              status.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="text-muted-foreground absolute top-2.5 left-3 h-4 w-4" />
              <Input
                aria-label="Search employees"
                placeholder="Name, email, or employee ID..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>

            <Select
              aria-label="Filter by branch"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Branches</option>
              {(branchesQuery.data?.items ?? []).map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by role"
              value={roleCode}
              onChange={(e) => {
                setRoleCode(e.target.value as RoleCode | '');
                setPage(1);
              }}
            >
              <option value="">All Staff Roles</option>
              {EMPLOYEE_ROLE_CODES.map((role) => (
                <option key={role} value={role}>
                  {role.replaceAll('_', ' ')}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter by status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as UserStatusValue | '');
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="PENDING_VERIFICATION">Invited / Pending</option>
              <option value="SUSPENDED">Suspended</option>
              <option value="INACTIVE">Inactive</option>
            </Select>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            {employeesQuery.isLoading ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
                <Loader2 className="text-primary h-5 w-5 animate-spin" />
                <span>Loading employees...</span>
              </div>
            ) : employeesQuery.isError ? (
              <div className="py-10 text-center">
                <p className="text-destructive text-sm font-medium">
                  {employeesQuery.error?.message || 'Unable to load employees.'}
                </p>
              </div>
            ) : !data || data.items.length === 0 ? (
              <EmptyStateCard
                icon={<Users className="h-8 w-8" />}
                title="No employees found"
                description="Onboard branch managers, supervisors, cashiers, or ticket operators to staff your cinemas."
                action={
                  <Button size="sm" asChild>
                    <Link href="/admin/employees/new">Onboard First Employee</Link>
                  </Button>
                }
              />
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Branches &amp; IDs</TableHead>
                      <TableHead>Roles</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((emp) => (
                      <TableRow key={emp.id}>
                        <TableCell>
                          <Link
                            href={`/admin/employees/${emp.id}`}
                            className="hover:text-primary font-medium transition-colors"
                          >
                            {emp.fullName}
                          </Link>
                          <p className="text-muted-foreground text-xs">{emp.email}</p>
                        </TableCell>
                        <TableCell>
                          {emp.branches.length === 0 ? (
                            <span className="text-muted-foreground text-xs">No branch</span>
                          ) : (
                            <div className="space-y-1">
                              {emp.branches.map((b) => (
                                <p key={b.branchId} className="text-xs">
                                  <span className="font-medium">{b.branchName}</span>{' '}
                                  <span className="text-muted-foreground font-mono">
                                    ({b.employeeCode})
                                  </span>
                                </p>
                              ))}
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1">
                            {emp.roles.map((r) => (
                              <RoleBadge key={r} role={r} />
                            ))}
                          </div>
                        </TableCell>
                        <TableCell>
                          <UserStatusBadge status={emp.status} />
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button variant="ghost" size="xs" asChild>
                              <Link href={`/admin/employees/${emp.id}`}>
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </Link>
                            </Button>
                            <Button variant="outline" size="xs" asChild>
                              <Link href={`/admin/employees/${emp.id}/edit`}>
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </Link>
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                <PaginationControls
                  page={data.meta.page}
                  totalPages={data.meta.totalPages}
                  totalItems={data.meta.totalItems}
                  limit={data.meta.limit}
                  onPageChange={setPage}
                />
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
