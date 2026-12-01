'use client';

import { AuthPortal, RoleCode } from '@scenovix/shared';
import { Bell, LogOut, QrCode, ShieldCheck, Ticket, User, UserCircle2 } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { type ReactNode, useState } from 'react';

import { AuthGuard } from '@/components/auth/auth-guard';
import { CustomerShell } from '@/components/customer/customer-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';

const ACCOUNT_NAV = [
  { href: '/account', label: 'Overview', icon: UserCircle2 },
  { href: '/account/bookings', label: 'My Bookings', icon: Ticket },
  { href: '/account/tickets', label: 'My Tickets', icon: QrCode },
  { href: '/account/notifications', label: 'Notifications', icon: Bell },
  { href: '/account/profile', label: 'Profile', icon: User },
  { href: '/account/security', label: 'Security & Sessions', icon: ShieldCheck },
];

export function CustomerAccountShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [signingOut, setSigningOut] = useState(false);

  async function handleSignOut() {
    setSigningOut(true);
    try {
      await logout(AuthPortal.Customer);
      router.replace('/login');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <AuthGuard portal={AuthPortal.Customer} allowedRoles={[RoleCode.Customer]}>
      <CustomerShell>
        <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          <div className="border-border/80 flex flex-col gap-4 border-b pb-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
                {user?.status ? (
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {user.status}
                  </Badge>
                ) : null}
              </div>
              <p className="text-muted-foreground text-sm">{description}</p>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={signingOut}
              onClick={() => void handleSignOut()}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>{signingOut ? 'Signing out...' : 'Sign Out'}</span>
            </Button>
          </div>

          <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
            <aside aria-label="Customer account sections">
              <nav className="flex gap-1.5 overflow-x-auto pb-1 lg:flex-col">
                {ACCOUNT_NAV.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'focus-visible:ring-ring flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                      )}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </aside>

            <div className="min-w-0 space-y-6">{children}</div>
          </div>
        </main>
      </CustomerShell>
    </AuthGuard>
  );
}
