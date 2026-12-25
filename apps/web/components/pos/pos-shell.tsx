'use client';

import {
  AuthPortal,
  EMPLOYEE_ROLE_CODES,
  formatMoney,
  PermissionCode,
  RoleCode,
} from '@scenovix/shared';
import {
  BarChart3,
  BookOpenCheck,
  Clock,
  Film,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Printer,
  Receipt,
  Scale,
  ScanLine,
  Settings,
  Ticket,
  UserCircle2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useMemo, useState } from 'react';

import { AuthGuard } from '@/components/auth/auth-guard';
import { NotificationCenter } from '@/components/notifications/notification-center';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { usePosActiveShift, usePosDashboard } from '@/hooks/use-pos';
import { usePosRealtime } from '@/hooks/use-pos-realtime';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';

interface PosNavItem {
  label: string;
  href: string;
  matchPrefixes: string[];
  requiredPermission?: PermissionCode;
  icon: ReactNode;
}

const POS_NAV_ITEMS: PosNavItem[] = [
  {
    label: 'Overview',
    href: '/pos/dashboard',
    matchPrefixes: ['/pos/dashboard'],
    requiredPermission: PermissionCode.PosDashboardView,
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: 'Sell Tickets',
    href: '/pos/sales/new',
    matchPrefixes: ['/pos/sales/new'],
    requiredPermission: PermissionCode.PosSalesCreate,
    icon: <Ticket className="h-4 w-4" />,
  },
  {
    label: 'Today Shows',
    href: '/pos/showtimes',
    matchPrefixes: ['/pos/showtimes'],
    requiredPermission: PermissionCode.SeatingView,
    icon: <Film className="h-4 w-4" />,
  },
  {
    label: 'Ticket Sales',
    href: '/pos/sales',
    matchPrefixes: ['/pos/sales'],
    requiredPermission: PermissionCode.PosSalesView,
    icon: <Receipt className="h-4 w-4" />,
  },
  {
    label: 'All Bookings',
    href: '/pos/bookings',
    matchPrefixes: ['/pos/bookings'],
    requiredPermission: PermissionCode.PosSalesView,
    icon: <BookOpenCheck className="h-4 w-4" />,
  },
  {
    label: 'Scan Ticket QR',
    href: '/pos/scanner',
    matchPrefixes: ['/pos/scanner'],
    requiredPermission: PermissionCode.TicketScan,
    icon: <ScanLine className="h-4 w-4" />,
  },
  {
    label: 'My Shifts',
    href: '/pos/shifts',
    matchPrefixes: ['/pos/shifts'],
    requiredPermission: PermissionCode.PosShiftsView,
    icon: <Clock className="h-4 w-4" />,
  },
  {
    label: 'Cash Close',
    href: '/pos/reconciliation',
    matchPrefixes: ['/pos/reconciliation'],
    requiredPermission: PermissionCode.PosShiftsReconcile,
    icon: <Scale className="h-4 w-4" />,
  },
  {
    label: 'Print Receipts',
    href: '/pos/receipts',
    matchPrefixes: ['/pos/receipts'],
    requiredPermission: PermissionCode.PosSalesView,
    icon: <Printer className="h-4 w-4" />,
  },
  {
    label: 'Daily Summary',
    href: '/pos/reports',
    matchPrefixes: ['/pos/reports'],
    requiredPermission: PermissionCode.PosReportsView,
    icon: <BarChart3 className="h-4 w-4" />,
  },
  {
    label: 'Sales Charts',
    href: '/pos/analytics',
    matchPrefixes: ['/pos/analytics'],
    requiredPermission: PermissionCode.AnalyticsViewBranch,
    icon: <BarChart3 className="h-4 w-4" />,
  },
  {
    label: 'Counters',
    href: '/pos/terminal',
    matchPrefixes: ['/pos/terminal'],
    requiredPermission: PermissionCode.PosTerminalsView,
    icon: <Monitor className="h-4 w-4" />,
  },
  {
    label: 'Settings',
    href: '/pos/settings',
    matchPrefixes: ['/pos/settings'],
    icon: <Settings className="h-4 w-4" />,
  },
  {
    label: 'My Profile',
    href: '/pos/profile',
    matchPrefixes: ['/pos/profile'],
    icon: <UserCircle2 className="h-4 w-4" />,
  },
];

const POS_PORTAL_ROLES: readonly RoleCode[] = [...EMPLOYEE_ROLE_CODES, RoleCode.SuperAdmin];

export function PosShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, accessToken, logout } = useAuth();
  const { isOnline } = useNetworkStatus();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const dashboardQuery = usePosDashboard();
  const activeShiftQuery = usePosActiveShift();

  const branchId = dashboardQuery.data?.branchId ?? activeShiftQuery.data?.branchId ?? null;
  const activeShift = activeShiftQuery.data?.shift ?? null;
  const { status: realtimeStatus } = usePosRealtime({ branchId, accessToken });

  const visibleNavItems = useMemo(() => {
    const perms = new Set(user?.permissions ?? []);
    return POS_NAV_ITEMS.filter(
      (item) => !item.requiredPermission || perms.has(item.requiredPermission),
    );
  }, [user?.permissions]);

  const handleLogout = async () => {
    await logout(AuthPortal.Employee);
    router.replace('/employee/login');
  };

  return (
    <AuthGuard portal={AuthPortal.Employee} allowedRoles={POS_PORTAL_ROLES}>
      <div className="min-h-screen bg-zinc-950 text-zinc-100">
        {!isOnline && (
          <div
            role="alert"
            className="no-print border-b border-rose-500/40 bg-rose-950/90 px-4 py-2 text-center text-xs font-medium text-rose-100"
          >
            Network Offline — Live seat inventory cannot be locked. Ticket sales and holds are
            temporarily disabled until connectivity returns.
          </div>
        )}

        <div className="flex min-h-screen">
          {/* Desktop Sidebar */}
          <aside className="no-print hidden w-64 shrink-0 border-r border-zinc-800/80 bg-zinc-950/95 lg:flex lg:flex-col">
            <div className="border-b border-zinc-800/80 px-5 py-4">
              <Link href="/pos/dashboard" className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-xs font-bold text-white">
                  POS
                </div>
                <div>
                  <p className="text-sm font-semibold tracking-tight text-white">Scenovix POS</p>
                  <p className="text-[11px] text-zinc-400">
                    {dashboardQuery.data?.branchCode
                      ? `${dashboardQuery.data.branchCode} · ${dashboardQuery.data.branchName}`
                      : 'Branch Counter'}
                  </p>
                </div>
              </Link>
            </div>

            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="POS navigation">
              {visibleNavItems.map((item) => {
                const isExactNew = item.href === '/pos/sales/new';
                const isActive = isExactNew
                  ? pathname === '/pos/sales/new'
                  : item.href === '/pos/sales'
                    ? pathname === '/pos/sales' ||
                      (pathname.startsWith('/pos/sales/') && pathname !== '/pos/sales/new')
                    : item.matchPrefixes.some(
                        (p) => pathname === p || pathname.startsWith(`${p}/`),
                      );
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                      isActive
                        ? 'bg-rose-600/15 text-rose-200 ring-1 ring-rose-500/30'
                        : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-100',
                    )}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <div className="border-t border-zinc-800/80 p-4 text-xs">
              <div className="mb-3 rounded-lg border border-zinc-800 bg-zinc-900/60 p-3">
                <p className="font-medium text-zinc-200">{user?.displayName ?? user?.email}</p>
                <p className="mt-0.5 text-[11px] text-zinc-400">{user?.roles.join(', ')}</p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full justify-start gap-2 border-zinc-800 bg-zinc-900/50 text-zinc-200 hover:bg-zinc-800"
                onClick={handleLogout}
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </Button>
            </div>
          </aside>

          {/* Mobile Drawer */}
          {sidebarOpen && (
            <div className="no-print fixed inset-0 z-50 flex lg:hidden">
              <div
                className="fixed inset-0 bg-black/70"
                onClick={() => setSidebarOpen(false)}
                aria-hidden="true"
              />
              <aside className="relative z-10 flex w-72 flex-col border-r border-zinc-800 bg-zinc-950 p-4">
                <div className="flex items-center justify-between pb-4">
                  <span className="text-sm font-semibold text-white">Scenovix POS</span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setSidebarOpen(false)}
                    aria-label="Close navigation"
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
                <nav className="flex-1 space-y-1 overflow-y-auto">
                  {visibleNavItems.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setSidebarOpen(false)}
                      className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-900"
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </Link>
                  ))}
                </nav>
                <Button type="button" variant="outline" size="sm" onClick={handleLogout}>
                  Sign out
                </Button>
              </aside>
            </div>
          )}

          <div className="flex min-w-0 flex-1 flex-col">
            {/* Top Header */}
            <header className="no-print sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 bg-zinc-950/90 px-4 py-3 backdrop-blur sm:px-6">
              <div className="flex items-center gap-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="lg:hidden"
                  onClick={() => setSidebarOpen(true)}
                  aria-label="Open navigation"
                >
                  <Menu className="h-5 w-5" />
                </Button>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {dashboardQuery.data && (
                    <Badge className="border-zinc-700 bg-zinc-900 text-zinc-200">
                      {dashboardQuery.data.branchName} ({dashboardQuery.data.branchCurrency})
                    </Badge>
                  )}
                  {activeShift ? (
                    <Link href={`/pos/shifts/${activeShift.id}`}>
                      <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-200 tabular-nums">
                        Shift Open · {activeShift.terminalCode ?? 'POS'} · Drawer{' '}
                        {formatMoney(activeShift.expectedCashInDrawer, activeShift.currency)}
                      </Badge>
                    </Link>
                  ) : (
                    <Link href="/pos/shifts/open">
                      <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-200">
                        No Active Shift — Open Shift
                      </Badge>
                    </Link>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs">
                <Badge
                  className={cn(
                    'gap-1.5 border',
                    isOnline
                      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'border-rose-500/30 bg-rose-500/15 text-rose-200',
                  )}
                >
                  {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
                  {isOnline ? 'Online' : 'Offline'}
                </Badge>
                <Badge
                  className={cn(
                    'hidden border sm:inline-flex',
                    realtimeStatus === 'connected'
                      ? 'border-sky-500/30 bg-sky-500/10 text-sky-300'
                      : 'border-zinc-700 bg-zinc-900 text-zinc-400',
                  )}
                >
                  Live POS: {realtimeStatus}
                </Badge>
                <NotificationCenter portal="pos" />
                <Button asChild size="sm" variant="default" className="h-8 text-xs">
                  <Link href="/pos/sales/new">Quick Sale</Link>
                </Button>
              </div>
            </header>

            <a
              href="#pos-main-content"
              className="focus:bg-primary focus:text-primary-foreground sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
            >
              Skip to main content
            </a>
            <main id="pos-main-content" className="flex-1 px-4 py-6 sm:px-6">
              {children}
            </main>
          </div>
        </div>
      </div>
    </AuthGuard>
  );
}
