'use client';

import type { AdminCinemaSummaryDto, CinemaStatusValue } from '@scenovix/shared';
import { Loader2, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { CinemaTable } from '@/components/admin/cinema/cinema-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useToast } from '@/components/ui/toast';
import { useAdminBranches } from '@/hooks/use-admin';
import { useAdminCinemas } from '@/hooks/use-cinema-layouts';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';

export default function AdminCinemasPage() {
  const { accessToken } = useAuth();
  const { toast } = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [branchId, setBranchId] = useState('');
  const [status, setStatus] = useState<CinemaStatusValue | ''>('');
  const [sortBy, setSortBy] = useState<'name' | 'code' | 'status' | 'createdAt'>('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const branchesQuery = useAdminBranches({ page: 1, limit: 100 });
  const cinemasQuery = useAdminCinemas({
    page,
    limit: 10,
    search,
    branchId: branchId || undefined,
    status,
    sortBy,
    sortOrder,
  });

  const handleToggleStatus = async (cinema: AdminCinemaSummaryDto) => {
    const nextStatus: CinemaStatusValue = cinema.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    try {
      await apiRequest(`/admin/cinemas/${cinema.id}/status`, {
        method: 'PATCH',
        accessToken,
        body: { status: nextStatus },
      });
      toast({
        title: 'Cinema status updated',
        description: `${cinema.name} is now ${nextStatus}.`,
        variant: 'success',
      });
      await cinemasQuery.refetch();
    } catch (error) {
      toast({
        title: 'Status update failed',
        description:
          error instanceof ApiClientError ? error.message : 'Unable to change cinema status.',
        variant: 'error',
      });
    }
  };

  return (
    <AdminShell
      title="Cinema Halls & Zones"
      subtitle="Configure unlimited cinema halls across branches, with multi-screen capacity rollups."
      actions={
        <Button size="sm" asChild>
          <Link href="/admin/cinemas/new">
            <Plus className="h-4 w-4" />
            New Cinema
          </Link>
        </Button>
      }
    >
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Search &amp; Filter Cinemas</CardTitle>
            <CardDescription>
              Filter across branch locations, cinema names/codes, and operational statuses.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search className="text-muted-foreground absolute top-2.5 left-3 h-4 w-4" />
              <Input
                aria-label="Search cinemas"
                placeholder="Name, code, or wing..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>

            <Select
              aria-label="Filter cinemas by branch"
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
              aria-label="Filter cinemas by status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as CinemaStatusValue | '');
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="MAINTENANCE">Maintenance</option>
              <option value="ARCHIVED">Archived</option>
            </Select>

            <Select
              aria-label="Sort cinemas by"
              value={`${sortBy}:${sortOrder}`}
              onChange={(e) => {
                const [nextBy, nextOrder] = e.target.value.split(':') as [
                  'name' | 'code' | 'status' | 'createdAt',
                  'asc' | 'desc',
                ];
                setSortBy(nextBy);
                setSortOrder(nextOrder);
                setPage(1);
              }}
            >
              <option value="createdAt:desc">Newest first</option>
              <option value="name:asc">Name (A–Z)</option>
              <option value="code:asc">Code (A–Z)</option>
              <option value="status:asc">Status</option>
            </Select>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            {cinemasQuery.isLoading ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
                <Loader2 className="text-primary h-5 w-5 animate-spin" />
                <span>Loading cinemas...</span>
              </div>
            ) : cinemasQuery.isError || !cinemasQuery.data ? (
              <p className="text-destructive py-10 text-center text-sm">
                {cinemasQuery.error?.message || 'Unable to load cinemas.'}
              </p>
            ) : (
              <CinemaTable
                items={cinemasQuery.data.items}
                page={cinemasQuery.data.meta.page}
                limit={cinemasQuery.data.meta.limit}
                totalItems={cinemasQuery.data.meta.totalItems}
                totalPages={cinemasQuery.data.meta.totalPages}
                onPageChange={setPage}
                onToggleStatus={(c) => void handleToggleStatus(c)}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
