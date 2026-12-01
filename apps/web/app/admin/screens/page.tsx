'use client';

import {
  SCREEN_STATUS_VALUES,
  SCREEN_TYPE_VALUES,
  type ScreenStatusValue,
  type ScreenTypeValue,
} from '@scenovix/shared';
import { Loader2, Plus, Search } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { formatScreenTypeLabel } from '@/components/admin/cinema/cinema-status-badges';
import { ScreenTable } from '@/components/admin/cinema/screen-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { useAdminBranches } from '@/hooks/use-admin';
import { useAdminCinemas, useAdminScreens } from '@/hooks/use-cinema-layouts';

export default function AdminScreensPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [branchId, setBranchId] = useState('');
  const [cinemaId, setCinemaId] = useState('');
  const [screenType, setScreenType] = useState<ScreenTypeValue | ''>('');
  const [status, setStatus] = useState<ScreenStatusValue | ''>('');

  const branchesQuery = useAdminBranches({ page: 1, limit: 100 });
  const cinemasQuery = useAdminCinemas({ page: 1, limit: 100, branchId: branchId || undefined });
  const screensQuery = useAdminScreens({
    page,
    limit: 10,
    search,
    branchId: branchId || undefined,
    cinemaId: cinemaId || undefined,
    screenType,
    status,
  });

  return (
    <AdminShell
      title="Screen Management"
      subtitle="Configure auditorium screens, inspect live calculated capacity, and launch the Layout Builder."
      actions={
        <Button size="sm" asChild>
          <Link href="/admin/screens/new">
            <Plus className="h-4 w-4" />
            New Screen
          </Link>
        </Button>
      }
    >
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Filter Screens</CardTitle>
            <CardDescription>
              Filter across branches, cinemas, projection formats, and statuses.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="text-muted-foreground absolute top-2.5 left-3 h-4 w-4" />
              <Input
                aria-label="Search screens"
                placeholder="Screen name or code..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>

            <Select
              aria-label="Filter screens by branch"
              value={branchId}
              onChange={(e) => {
                setBranchId(e.target.value);
                setCinemaId('');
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
              aria-label="Filter screens by cinema"
              value={cinemaId}
              onChange={(e) => {
                setCinemaId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Cinemas</option>
              {(cinemasQuery.data?.items ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter screens by type"
              value={screenType}
              onChange={(e) => {
                setScreenType(e.target.value as ScreenTypeValue | '');
                setPage(1);
              }}
            >
              <option value="">All Formats</option>
              {SCREEN_TYPE_VALUES.map((t) => (
                <option key={t} value={t}>
                  {formatScreenTypeLabel(t)}
                </option>
              ))}
            </Select>

            <Select
              aria-label="Filter screens by status"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as ScreenStatusValue | '');
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              {SCREEN_STATUS_VALUES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            {screensQuery.isLoading ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
                <Loader2 className="text-primary h-5 w-5 animate-spin" />
                <span>Loading screens...</span>
              </div>
            ) : screensQuery.isError || !screensQuery.data ? (
              <p className="text-destructive py-10 text-center text-sm">
                {screensQuery.error?.message || 'Unable to load screens.'}
              </p>
            ) : (
              <ScreenTable
                items={screensQuery.data.items}
                page={screensQuery.data.meta.page}
                limit={screensQuery.data.meta.limit}
                totalItems={screensQuery.data.meta.totalItems}
                totalPages={screensQuery.data.meta.totalPages}
                onPageChange={setPage}
              />
            )}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
