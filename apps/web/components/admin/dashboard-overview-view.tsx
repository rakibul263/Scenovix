'use client';

import { formatMoney } from '@scenovix/shared';
import {
  Activity,
  Building2,
  CheckCircle2,
  Database,
  Film,
  Loader2,
  MonitorPlay,
  Plus,
  ShieldCheck,
  Ticket,
  Users,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';

import { AdminShell } from '@/components/admin/admin-shell';
import {
  BranchStatusBadge,
  EmptyStateCard,
  formatDateTime,
  UserStatusBadge,
} from '@/components/admin/status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAdminBranchPerformance, useAdminDashboardOverview } from '@/hooks/use-admin';

export function DashboardOverviewView() {
  const overviewQuery = useAdminDashboardOverview();
  const performanceQuery = useAdminBranchPerformance();

  const overview = overviewQuery.data;
  const performance = performanceQuery.data ?? [];

  return (
    <AdminShell
      title="Global Control Center"
      subtitle="Real-time multi-branch cinema infrastructure, staff onboarding, and system governance."
      actions={
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link href="/admin/employees/new">
              <Plus className="h-4 w-4" />
              Add Employee
            </Link>
          </Button>
          <Button size="sm" asChild>
            <Link href="/admin/branches/new">
              <Plus className="h-4 w-4" />
              New Branch
            </Link>
          </Button>
        </div>
      }
    >
      {overviewQuery.isLoading ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-20 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Loading live platform metrics...</span>
        </div>
      ) : overviewQuery.isError || !overview ? (
        <Card className="border-destructive/40">
          <CardContent className="py-8 text-center">
            <p className="text-sm font-semibold">Unable to load dashboard overview</p>
            <p className="text-muted-foreground mt-1 text-xs">
              {overviewQuery.error?.message || 'An unexpected error occurred.'}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => void overviewQuery.refetch()}
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {/* Primary Metric Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Total Branches</CardDescription>
                <Building2 className="text-primary h-4 w-4" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{overview.stats.totalBranches}</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {overview.stats.activeBranches} active · {overview.stats.inactiveBranches}{' '}
                  inactive · {overview.stats.archivedBranches} archived
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Branch Staff</CardDescription>
                <Users className="text-primary h-4 w-4" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{overview.stats.totalEmployees}</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {overview.stats.activeEmployees} active staff accounts
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Screens &amp; Catalog</CardDescription>
                <MonitorPlay className="text-primary h-4 w-4" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">{overview.stats.totalScreens}</p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {overview.stats.totalMovies} movies · {overview.stats.totalShowtimes} showtimes
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardDescription>Bookings &amp; Revenue</CardDescription>
                <Wallet className="text-primary h-4 w-4" />
              </CardHeader>
              <CardContent>
                <p className="text-2xl font-bold">
                  {formatMoney(overview.stats.totalRevenue, overview.stats.currency)}
                </p>
                <p className="text-muted-foreground mt-1 text-xs">
                  {overview.stats.totalBookings} bookings · {overview.stats.totalTicketsSold}{' '}
                  tickets sold
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Distribution + System Health */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-base">Branch Status Distribution</CardTitle>
                <CardDescription>
                  Live database count across operational branch lifecycle states
                </CardDescription>
              </CardHeader>
              <CardContent>
                {overview.stats.totalBranches === 0 ? (
                  <EmptyStateCard
                    icon={<Building2 className="h-8 w-8" />}
                    title="No branches created yet"
                    description="Create your first cinema branch to begin assigning managers, screens, and staff."
                    action={
                      <Button size="sm" asChild>
                        <Link href="/admin/branches/new">Create First Branch</Link>
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    {overview.branchStatusDistribution.map((item) => {
                      const pct =
                        overview.stats.totalBranches > 0
                          ? Math.round((item.count / overview.stats.totalBranches) * 100)
                          : 0;
                      return (
                        <div key={item.status} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs">
                            <div className="flex items-center gap-2">
                              <BranchStatusBadge status={item.status} />
                            </div>
                            <span className="text-muted-foreground font-mono">
                              {item.count} ({pct}%)
                            </span>
                          </div>
                          <div className="bg-muted h-2 overflow-hidden rounded-full">
                            <div
                              className="bg-primary h-full rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">System Health</CardTitle>
                <CardDescription>Backend &amp; PostgreSQL connectivity snapshot</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="border-border/70 flex items-center justify-between rounded-lg border p-3">
                  <span className="text-muted-foreground flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                    API Service
                  </span>
                  <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
                    {overview.systemHealth.apiStatus.toUpperCase()}
                  </Badge>
                </div>
                <div className="border-border/70 flex items-center justify-between rounded-lg border p-3">
                  <span className="text-muted-foreground flex items-center gap-2">
                    <Database className="h-4 w-4 text-emerald-400" />
                    PostgreSQL
                  </span>
                  <Badge
                    className={
                      overview.systemHealth.databaseConnected
                        ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                        : 'border-rose-500/30 bg-rose-500/15 text-rose-300'
                    }
                  >
                    {overview.systemHealth.databaseConnected ? 'CONNECTED' : 'UNAVAILABLE'}
                  </Badge>
                </div>
                <p className="text-muted-foreground text-xs">
                  Checked {formatDateTime(overview.systemHealth.checkedAt)}
                </p>
                <div className="border-border/70 flex flex-wrap gap-2 border-t pt-3">
                  <Button variant="outline" size="xs" asChild>
                    <Link href="/admin/roles">Roles &amp; RBAC</Link>
                  </Button>
                  <Button variant="outline" size="xs" asChild>
                    <Link href="/admin/settings">Settings</Link>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Branch Performance Summary */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div>
                <CardTitle className="text-base">Branch Performance &amp; Capacity</CardTitle>
                <CardDescription>
                  Real database aggregates per branch (zero placeholders when downstream modules
                  have no records yet)
                </CardDescription>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/admin/branches">Manage All Branches</Link>
              </Button>
            </CardHeader>
            <CardContent>
              {performance.length === 0 ? (
                <EmptyStateCard
                  icon={<Film className="h-8 w-8" />}
                  title="No branch records available"
                  description="Add cinema branches to track staff capacity, screens, showtimes, and booking totals."
                />
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Branch</TableHead>
                      <TableHead>City</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Staff</TableHead>
                      <TableHead className="text-right">Screens</TableHead>
                      <TableHead className="text-right">Showtimes</TableHead>
                      <TableHead className="text-right">Bookings</TableHead>
                      <TableHead className="text-right">Revenue</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {performance.map((row) => (
                      <TableRow key={row.branchId}>
                        <TableCell>
                          <Link
                            href={`/admin/branches/${row.branchId}`}
                            className="hover:text-primary font-medium transition-colors"
                          >
                            {row.branchName}
                          </Link>
                          <p className="text-muted-foreground font-mono text-xs">
                            {row.branchCode}
                          </p>
                        </TableCell>
                        <TableCell>{row.city}</TableCell>
                        <TableCell>
                          <BranchStatusBadge status={row.status} />
                        </TableCell>
                        <TableCell className="text-right font-mono">{row.employeeCount}</TableCell>
                        <TableCell className="text-right font-mono">{row.screenCount}</TableCell>
                        <TableCell className="text-right font-mono">{row.showtimeCount}</TableCell>
                        <TableCell className="text-right font-mono">{row.bookingCount}</TableCell>
                        <TableCell className="text-right font-mono">
                          {formatMoney(row.revenue, row.currency)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {/* Recent Branches, Staff & Activity */}
          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Recent Branches</CardTitle>
                <Link
                  href="/admin/branches"
                  className="text-primary text-xs font-medium hover:underline"
                >
                  View all
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {overview.recentBranches.length === 0 ? (
                  <p className="text-muted-foreground text-xs">No branches created yet.</p>
                ) : (
                  overview.recentBranches.map((branch) => (
                    <Link
                      key={branch.id}
                      href={`/admin/branches/${branch.id}`}
                      className="border-border/70 hover:bg-muted/50 flex items-center justify-between rounded-lg border p-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{branch.name}</p>
                        <p className="text-muted-foreground text-xs">
                          {branch.code} · {branch.city}
                        </p>
                      </div>
                      <BranchStatusBadge status={branch.status} />
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Recent Employees</CardTitle>
                <Link
                  href="/admin/employees"
                  className="text-primary text-xs font-medium hover:underline"
                >
                  View all
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {overview.recentEmployees.length === 0 ? (
                  <p className="text-muted-foreground text-xs">
                    No branch employees onboarded yet.
                  </p>
                ) : (
                  overview.recentEmployees.map((emp) => (
                    <Link
                      key={emp.id}
                      href={`/admin/employees/${emp.id}`}
                      className="border-border/70 hover:bg-muted/50 flex items-center justify-between gap-2 rounded-lg border p-3 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">{emp.fullName}</p>
                        <p className="text-muted-foreground truncate text-xs">{emp.email}</p>
                      </div>
                      <UserStatusBadge status={emp.status} />
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-base">Recent Activity</CardTitle>
                <Link
                  href="/admin/activity-logs"
                  className="text-primary text-xs font-medium hover:underline"
                >
                  Audit logs
                </Link>
              </CardHeader>
              <CardContent className="space-y-3">
                {overview.recentActivities.length === 0 ? (
                  <p className="text-muted-foreground text-xs">No audit events recorded yet.</p>
                ) : (
                  overview.recentActivities.slice(0, 5).map((log) => (
                    <div
                      key={log.id}
                      className="border-border/70 flex items-start gap-2.5 rounded-lg border p-3"
                    >
                      {log.action.includes('CREATED') ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                      ) : log.action.includes('TICKET') ? (
                        <Ticket className="text-primary mt-0.5 h-4 w-4 shrink-0" />
                      ) : (
                        <Activity className="text-primary mt-0.5 h-4 w-4 shrink-0" />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-mono text-xs font-semibold">{log.action}</p>
                        <p className="text-muted-foreground truncate text-xs">
                          {log.actorName || log.actorEmail || 'System'} · {log.resourceType}
                        </p>
                        <p className="text-muted-foreground mt-0.5 text-[11px]">
                          {formatDateTime(log.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
