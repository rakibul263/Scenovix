'use client';

import type { BranchStatusValue } from '@scenovix/shared';
import { Building2, Eye, Loader2, Pencil, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import {
  BranchStatusBadge,
  EmptyStateCard,
  PaginationControls,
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
import { useAdminBranches } from '@/hooks/use-admin';

export default function AdminBranchesListPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<BranchStatusValue | ''>('');
  const [city, setCity] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'code' | 'city' | 'status' | 'createdAt'>(
    'createdAt',
  );
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const branchesQuery = useAdminBranches({
    page,
    limit: 10,
    search,
    status,
    city,
    sortBy,
    sortOrder,
  });

  const data = branchesQuery.data;

  return (
    <AdminShell
      title="Branch Management"
      subtitle="Create, monitor, configure, and govern unlimited cinema branches across locations."
      actions={
        <Button size="sm" asChild>
          <Link href="/admin/branches/new">
            <Plus className="h-4 w-4" />
            Create Branch
          </Link>
        </Button>
      }
    >
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Filter &amp; Search Branches</CardTitle>
            <CardDescription>
              Server-side filtering across branch names, codes, cities, and lifecycle statuses.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative lg:col-span-2">
              <Search className="text-muted-foreground absolute top-2.5 left-3 h-4 w-4" />
              <Input
                aria-label="Search branches"
                placeholder="Search by branch name or code..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>

            <Input
              aria-label="Filter by city"
              placeholder="City (e.g. Dhaka)"
              value={city}
              onChange={(e) => {
                setCity(e.target.value);
                setPage(1);
              }}
            />

            <Select
              aria-label="Filter by branch status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as BranchStatusValue | '');
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="ARCHIVED">Archived</option>
            </Select>

            <div className="flex gap-2">
              <Select
                aria-label="Sort branches by"
                value={`${sortBy}:${sortOrder}`}
                onChange={(e) => {
                  const [nextBy, nextOrder] = e.target.value.split(':') as [
                    'name' | 'code' | 'city' | 'status' | 'createdAt',
                    'asc' | 'desc',
                  ];
                  setSortBy(nextBy);
                  setSortOrder(nextOrder);
                  setPage(1);
                }}
              >
                <option value="createdAt:desc">Newest first</option>
                <option value="createdAt:asc">Oldest first</option>
                <option value="name:asc">Name (A–Z)</option>
                <option value="code:asc">Code (A–Z)</option>
                <option value="city:asc">City (A–Z)</option>
              </Select>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            {branchesQuery.isLoading ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
                <Loader2 className="text-primary h-5 w-5 animate-spin" />
                <span>Loading branches...</span>
              </div>
            ) : branchesQuery.isError ? (
              <div className="py-10 text-center">
                <p className="text-destructive text-sm font-medium">
                  {branchesQuery.error?.message || 'Failed to load branches.'}
                </p>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-3"
                  onClick={() => void branchesQuery.refetch()}
                >
                  Retry
                </Button>
              </div>
            ) : !data || data.items.length === 0 ? (
              <EmptyStateCard
                icon={<Building2 className="h-8 w-8" />}
                title="No matching branches found"
                description="Try clearing search filters or register a new cinema branch."
                action={
                  <Button size="sm" asChild>
                    <Link href="/admin/branches/new">Create Branch</Link>
                  </Button>
                }
              />
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Branch</TableHead>
                      <TableHead>Code</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead>Manager</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Staff</TableHead>
                      <TableHead className="text-right">Screens</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((branch) => (
                      <TableRow key={branch.id}>
                        <TableCell>
                          <Link
                            href={`/admin/branches/${branch.id}`}
                            className="hover:text-primary font-medium transition-colors"
                          >
                            {branch.name}
                          </Link>
                          <p className="text-muted-foreground text-xs">{branch.slug}</p>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{branch.code}</TableCell>
                        <TableCell>
                          <p className="text-sm">{branch.city}</p>
                          <p className="text-muted-foreground text-xs">{branch.country}</p>
                        </TableCell>
                        <TableCell>
                          {branch.manager ? (
                            <div>
                              <p className="text-sm">{branch.manager.name}</p>
                              <p className="text-muted-foreground text-xs">
                                {branch.manager.email}
                              </p>
                            </div>
                          ) : (
                            <span className="text-muted-foreground text-xs">Unassigned</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <BranchStatusBadge status={branch.status} />
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {branch.employeeCount}
                        </TableCell>
                        <TableCell className="text-right font-mono">{branch.screenCount}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button variant="ghost" size="xs" asChild>
                              <Link href={`/admin/branches/${branch.id}`}>
                                <Eye className="h-3.5 w-3.5" />
                                View
                              </Link>
                            </Button>
                            <Button variant="outline" size="xs" asChild>
                              <Link href={`/admin/branches/${branch.id}/edit`}>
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
