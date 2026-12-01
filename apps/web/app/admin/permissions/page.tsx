'use client';

import { ArrowLeft, KeyRound, Loader2, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { EmptyStateCard } from '@/components/admin/status-badges';
import { Badge } from '@/components/ui/badge';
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
import { useAdminPermissions } from '@/hooks/use-admin';

export default function AdminPermissionsPage() {
  const [search, setSearch] = useState('');
  const [resource, setResource] = useState('');

  const allPermissionsQuery = useAdminPermissions();
  const filteredQuery = useAdminPermissions({ search, resource });

  const resources = useMemo(() => {
    const set = new Set((allPermissionsQuery.data ?? []).map((p) => p.resource));
    return Array.from(set).sort();
  }, [allPermissionsQuery.data]);

  const items = filteredQuery.data ?? [];

  return (
    <AdminShell
      title="Permissions Catalog"
      subtitle="Master list of platform RBAC permissions grouped by domain resource."
      actions={
        <Button size="sm" variant="outline" asChild>
          <Link href="/admin/roles">
            <ArrowLeft className="h-4 w-4" />
            Manage Roles
          </Link>
        </Button>
      }
    >
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Search Permissions</CardTitle>
            <CardDescription>Filter by resource category or permission code.</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <div className="relative">
              <Search className="text-muted-foreground absolute top-2.5 left-3 h-4 w-4" />
              <Input
                aria-label="Search permissions"
                placeholder="Search code or description..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select
              aria-label="Filter by resource"
              value={resource}
              onChange={(e) => setResource(e.target.value)}
            >
              <option value="">All Resources</option>
              {resources.map((res) => (
                <option key={res} value={res}>
                  {res}
                </option>
              ))}
            </Select>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            {filteredQuery.isLoading ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
                <Loader2 className="text-primary h-5 w-5 animate-spin" />
                <span>Loading permissions...</span>
              </div>
            ) : items.length === 0 ? (
              <EmptyStateCard
                icon={<KeyRound className="h-8 w-8" />}
                title="No matching permissions"
                description="Clear filters to inspect the full permission catalog."
              />
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Code</TableHead>
                    <TableHead>Resource</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Description</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map((perm) => (
                    <TableRow key={perm.id}>
                      <TableCell className="font-mono text-xs font-semibold">{perm.code}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono">
                          {perm.resource}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{perm.action}</TableCell>
                      <TableCell className="text-muted-foreground text-xs">
                        {perm.description || '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
