'use client';

import { AuthPortal, PermissionCode, RoleCode } from '@scenovix/shared';
import {
  Activity,
  Armchair,
  Building2,
  CalendarClock,
  CalendarDays,
  Clapperboard,
  Film,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  MonitorPlay,
  Settings,
  ShieldCheck,
  Tag,
  UserCircle2,
  Users,
  Video,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useMemo, useState } from 'react';

import { AuthGuard } from '@/components/auth/auth-guard';
import { NotificationCenter } from '@/components/notifications/notification-center';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';

interface NavItem {
  label: string;
  href: string;
  matchPrefixes: string[];
  requiredPermission?: PermissionCode;
  icon: ReactNode;
}

const ADMIN_NAV_ITEMS: NavItem[] = [
  {
    label: 'Overview',
    href: '/admin/dashboard',
    matchPrefixes: ['/admin/dashboard'],
    requiredPermission: PermissionCode.ReportView,
    icon: <LayoutDashboard className="h-4 w-4" />,
  },
  {
    label: 'Revenue & Charts',
    href: '/admin/analytics',
    matchPrefixes: ['/admin/analytics'],
    requiredPermission: PermissionCode.AnalyticsViewGlobal,
    icon: <Activity className="h-4 w-4" />,
  },
  {
    label: 'Download Reports',
    href: '/admin/reports',
    matchPrefixes: ['/admin/reports'],
    requiredPermission: PermissionCode.ReportsExportGlobal,
    icon: <Activity className="h-4 w-4" />,
  },
  {
    label: 'Cinema Branches',
    href: '/admin/branches',
    matchPrefixes: ['/admin/branches'],
    requiredPermission: PermissionCode.BranchView,
    icon: <Building2 className="h-4 w-4" />,
  },
  {
    label: 'Theaters',
    href: '/admin/cinemas',
    matchPrefixes: ['/admin/cinemas'],
    requiredPermission: PermissionCode.CinemaView,
    icon: <Film className="h-4 w-4" />,
  },
  {
    label: 'Halls & Screens',
    href: '/admin/screens',
    matchPrefixes: ['/admin/screens'],
    requiredPermission: PermissionCode.CinemaView,
    icon: <MonitorPlay className="h-4 w-4" />,
  },
  {
    label: 'Seat Types & Prices',
    href: '/admin/seat-categories',
    matchPrefixes: ['/admin/seat-categories'],
    requiredPermission: PermissionCode.SeatingView,
    icon: <Armchair className="h-4 w-4" />,
  },
  {
    label: 'Movies & Banners',
    href: '/admin/movies',
    matchPrefixes: ['/admin/movies'],
    requiredPermission: PermissionCode.MovieView,
    icon: <Video className="h-4 w-4" />,
  },
  {
    label: 'Movie Genres',
    href: '/admin/genres',
    matchPrefixes: ['/admin/genres'],
    requiredPermission: PermissionCode.MovieView,
    icon: <Tag className="h-4 w-4" />,
  },
  {
    label: 'Show Schedule',
    href: '/admin/showtimes',
    matchPrefixes: ['/admin/showtimes'],
    requiredPermission: PermissionCode.CinemaView,
    icon: <CalendarClock className="h-4 w-4" />,
  },
  {
    label: 'Calendar View',
    href: '/admin/showtimes/calendar',
    matchPrefixes: ['/admin/showtimes/calendar'],
    requiredPermission: PermissionCode.CinemaView,
    icon: <CalendarDays className="h-4 w-4" />,
  },
  {
    label: 'Branch Staff',
    href: '/admin/employees',
    matchPrefixes: ['/admin/employees'],
    requiredPermission: PermissionCode.EmployeeView,
    icon: <Users className="h-4 w-4" />,
  },
  {
    label: 'Staff Roles',
    href: '/admin/roles',
    matchPrefixes: ['/admin/roles'],
    requiredPermission: PermissionCode.SettingsView,
    icon: <ShieldCheck className="h-4 w-4" />,
  },
  {
    label: 'Access Rules',
    href: '/admin/permissions',
    matchPrefixes: ['/admin/permissions'],
    requiredPermission: PermissionCode.SettingsView,
    icon: <KeyRound className="h-4 w-4" />,
  },
  {
    label: 'Audit History',
    href: '/admin/activity-logs',
    matchPrefixes: ['/admin/activity-logs'],
    requiredPermission: PermissionCode.SettingsView,
    icon: <Activity className="h-4 w-4" />,
  },
  {
    label: 'Live System',
    href: '/admin/realtime',
    matchPrefixes: ['/admin/realtime'],
    requiredPermission: PermissionCode.SettingsView,
    icon: <Activity className="h-4 w-4" />,
  },
  {
    label: 'App Settings',
    href: '/admin/settings',
    matchPrefixes: ['/admin/settings'],
    requiredPermission: PermissionCode.SettingsView,
    icon: <Settings className="h-4 w-4" />,
  },
  {
    label: 'My Profile',
    href: '/admin/profile',
    matchPrefixes: ['/admin/profile'],
    icon: <UserCircle2 className="h-4 w-4" />,
  },
];

function AdminShellContent({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const visibleNavItems = useMemo(() => {
    const permSet = new Set(user?.permissions ?? []);
    return ADMIN_NAV_ITEMS.filter(
      (item) => !item.requiredPermission || permSet.has(item.requiredPermission),
    );
  }, [user?.permissions]);

  const isNavItemActive = (item: NavItem) => {
    if (item.href === '/admin/dashboard' && pathname === '/admin') {
      return true;
    }
    if (item.href === '/admin/showtimes' && pathname?.startsWith('/admin/showtimes/calendar')) {
      return false;
    }
    return item.matchPrefixes.some((prefix) => pathname?.startsWith(prefix));
  };

  return (
    <div className="bg-background text-foreground flex min-h-screen">
      {/* Desktop Sidebar */}
      <aside className="border-border/80 bg-card/60 hidden w-64 shrink-0 flex-col border-r lg:flex">
        <div className="border-border/70 flex h-16 items-center gap-2.5 border-b px-5">
          <div className="bg-primary/15 text-primary flex h-9 w-9 items-center justify-center rounded-lg">
            <Clapperboard className="h-5 w-5" />
          </div>
          <div>
            <Link href="/admin/dashboard" className="text-sm font-bold tracking-tight">
              Scenovix
            </Link>
            <p className="text-muted-foreground text-[11px]">Super Admin Control</p>
          </div>
        </div>

        <nav aria-label="Admin navigation" className="flex-1 space-y-1 p-3">
          {visibleNavItems.map((item) => {
            const active = isNavItemActive(item);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                )}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-border/70 border-t p-4">
          <div className="bg-background/60 border-border/60 rounded-lg border p-3">
            <p className="truncate text-xs font-semibold">
              {user?.displayName ||
                `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
                'Super Admin'}
            </p>
            <p className="text-muted-foreground truncate text-[11px]">{user?.email}</p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <Badge variant="outline" className="text-[10px]">
                SUPER_ADMIN
              </Badge>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => void logout(AuthPortal.Admin)}
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign out
              </Button>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="bg-card border-border relative z-10 flex w-72 flex-col border-r p-4">
            <div className="mb-4 flex items-center justify-between">
              <span className="text-sm font-bold">Scenovix Admin</span>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            <nav className="flex-1 space-y-1">
              {visibleNavItems.map((item) => {
                const active = isNavItemActive(item);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium',
                      active
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                    )}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
            <Button
              type="button"
              variant="outline"
              className="mt-4 w-full"
              onClick={() => void logout(AuthPortal.Admin)}
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </Button>
          </aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="border-border/70 bg-background/90 sticky top-0 z-20 flex min-h-16 items-center justify-between gap-4 border-b px-4 py-3 backdrop-blur-md sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </Button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold tracking-tight sm:text-xl">{title}</h1>
              {subtitle ? (
                <p className="text-muted-foreground truncate text-xs">{subtitle}</p>
              ) : null}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {actions}
            <NotificationCenter portal="admin" />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="hidden sm:inline-flex"
              asChild
            >
              <Link href="/admin/profile">
                {user?.displayName ||
                  `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() ||
                  'Profile'}
              </Link>
            </Button>
          </div>
        </header>

        <a
          href="#admin-main-content"
          className="focus:bg-primary focus:text-primary-foreground sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:px-4 focus:py-2 focus:text-sm focus:font-semibold"
        >
          Skip to main content
        </a>
        <main id="admin-main-content" className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}

export function AdminShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <AuthGuard portal={AuthPortal.Admin} allowedRoles={[RoleCode.SuperAdmin]}>
      <AdminShellContent title={title} subtitle={subtitle} actions={actions}>
        {children}
      </AdminShellContent>
    </AuthGuard>
  );
}
