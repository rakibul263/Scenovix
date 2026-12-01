'use client';

import type { AdminAuditLogDto } from '@scenovix/shared';
import { Activity, Eye, Loader2, Search } from 'lucide-react';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import {
  EmptyStateCard,
  formatDateTime,
  PaginationControls,
} from '@/components/admin/status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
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
import { useAdminAuditLogs, useAdminBranches } from '@/hooks/use-admin';

export default function AdminActivityLogsPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [branchId, setBranchId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [selectedLog, setSelectedLog] = useState<AdminAuditLogDto | null>(null);

  const branchesQuery = useAdminBranches({ page: 1, limit: 100 });
  const logsQuery = useAdminAuditLogs({
    page,
    limit: 20,
    search,
    action,
    branchId: branchId || undefined,
    from: from ? new Date(`${from}T00:00:00.000Z`).toISOString() : undefined,
    to: to ? new Date(`${to}T23:59:59.999Z`).toISOString() : undefined,
  });

  const data = logsQuery.data;

  return (
    <AdminShell
      title="Global Activity Logs"
      subtitle="Immutable audit trail of security, branch, staff, role, and system configuration events."
    >
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Filter Audit Events</CardTitle>
            <CardDescription>
              Filter across actors, branches, action types, and date boundaries.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="relative">
              <Search className="text-muted-foreground absolute top-2.5 left-3 h-4 w-4" />
              <Input
                aria-label="Search audit logs"
                placeholder="Search actor, resource, action..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>

            <Input
              aria-label="Filter by action"
              placeholder="Action (e.g. ADMIN_BRANCH)"
              value={action}
              onChange={(e) => {
                setAction(e.target.value);
                setPage(1);
              }}
            />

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

            <Input
              type="date"
              aria-label="From date"
              value={from}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
            />

            <Input
              type="date"
              aria-label="To date"
              value={to}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
            />
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            {logsQuery.isLoading ? (
              <div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
                <Loader2 className="text-primary h-5 w-5 animate-spin" />
                <span>Loading audit events...</span>
              </div>
            ) : !data || data.items.length === 0 ? (
              <EmptyStateCard
                icon={<Activity className="h-8 w-8" />}
                title="No activity logs found"
                description="Adjust date or action filters to inspect recorded audit events."
              />
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Actor</TableHead>
                      <TableHead>Action</TableHead>
                      <TableHead>Target</TableHead>
                      <TableHead>Branch</TableHead>
                      <TableHead className="text-right">Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.items.map((log) => (
                      <TableRow key={log.id}>
                        <TableCell className="text-xs whitespace-nowrap">
                          {formatDateTime(log.createdAt)}
                        </TableCell>
                        <TableCell>
                          <p className="text-xs font-medium">{log.actorName || 'System'}</p>
                          <p className="text-muted-foreground text-[11px]">{log.actorEmail}</p>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-mono text-[11px]">
                            {log.action}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs">
                          <span className="font-mono">{log.resourceType}</span>
                          {log.resourceId ? (
                            <p className="text-muted-foreground max-w-32 truncate font-mono text-[11px]">
                              {log.resourceId}
                            </p>
                          ) : null}
                        </TableCell>
                        <TableCell className="text-xs">
                          {log.branchName ? `${log.branchName} (${log.branchCode})` : 'Global'}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => setSelectedLog(log)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Inspect
                          </Button>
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

      <Dialog open={Boolean(selectedLog)} onOpenChange={(open) => !open && setSelectedLog(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">{selectedLog?.action}</DialogTitle>
            <DialogDescription>
              {selectedLog
                ? `${formatDateTime(selectedLog.createdAt)} · ${selectedLog.actorName || selectedLog.actorEmail || 'System'}`
                : ''}
            </DialogDescription>
          </DialogHeader>
          {selectedLog ? (
            <div className="mt-4 space-y-4 text-xs">
              <div className="grid gap-2 sm:grid-cols-2">
                <p>
                  <span className="text-muted-foreground">Resource:</span>{' '}
                  <span className="font-mono">{selectedLog.resourceType}</span>
                </p>
                <p>
                  <span className="text-muted-foreground">IP Address:</span>{' '}
                  <span className="font-mono">{selectedLog.ipAddress || '—'}</span>
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-muted-foreground mb-1 font-medium uppercase">Before State</p>
                  <pre className="bg-background border-border max-h-56 overflow-auto rounded-lg border p-3 font-mono text-[11px]">
                    {JSON.stringify(selectedLog.beforeState, null, 2) || 'null'}
                  </pre>
                </div>
                <div>
                  <p className="text-muted-foreground mb-1 font-medium uppercase">After State</p>
                  <pre className="bg-background border-border max-h-56 overflow-auto rounded-lg border p-3 font-mono text-[11px]">
                    {JSON.stringify(selectedLog.afterState, null, 2) || 'null'}
                  </pre>
                </div>
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </AdminShell>
  );
}
