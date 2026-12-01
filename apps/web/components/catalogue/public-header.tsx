'use client';

import { AuthPortal, EMPLOYEE_ROLE_CODES, RoleCode } from '@scenovix/shared';
import {
  Building2,
  Clapperboard,
  Film,
  Home,
  LogOut,
  Menu,
  Shield,
  Sparkles,
  Ticket,
  User,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useState } from 'react';

import { BranchSelector } from '@/components/catalogue/branch-selector';
import { NotificationCenter } from '@/components/notifications/notification-center';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { useAuth } from '@/providers/auth-provider';

const NAV_LINKS = [
  { href: '/', label: 'Home', icon: Home, matchPrefix: false },
  { href: '/movies', label: 'Movies', icon: Film, matchPrefix: true },
  { href: '/now-showing', label: 'Now Showing', icon: Ticket, matchPrefix: false },
  { href: '/coming-soon', label: 'Coming Soon', icon: Sparkles, matchPrefix: false },
  { href: '/branches', label: 'Branches', icon: Building2, matchPrefix: true },
];

export function PublicHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const isCustomer = Boolean(user && user.roles.includes(RoleCode.Customer));
  const isAdmin = Boolean(user && user.roles.includes(RoleCode.SuperAdmin));
  const isEmployee = Boolean(
    user && !isAdmin && user.roles.some((r) => EMPLOYEE_ROLE_CODES.includes(r)),
  );

  async function handleCustomerSignOut() {
    await logout(AuthPortal.Customer);
    setMobileMenuOpen(false);
    router.refresh();
  }

  return (
    <header className="border-border/80 bg-background/95 sticky top-0 z-40 border-b backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-5">
          <Link
            href="/"
            className="focus-visible:ring-ring flex shrink-0 items-center gap-2.5 rounded-lg focus-visible:ring-2 focus-visible:outline-none"
          >
            <div className="bg-primary text-primary-foreground flex h-9 w-9 items-center justify-center rounded-lg shadow-sm">
              <Clapperboard className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight">Scenovix</span>
              <p className="text-muted-foreground hidden text-[11px] leading-none sm:block">
                Cinema Experience
              </p>
            </div>
          </Link>

          <nav
            aria-label="Primary customer navigation"
            className="hidden items-center gap-1 lg:flex"
          >
            {NAV_LINKS.map((link) => {
              const Icon = link.icon;
              const active = link.matchPrefix
                ? pathname === link.href || pathname.startsWith(`${link.href}/`)
                : pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'focus-visible:ring-ring flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:bg-accent hover:text-accent-foreground',
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block">
            <BranchSelector />
          </div>

          {isAuthenticated && user ? (
            isCustomer ? (
              <div className="hidden items-center gap-1.5 sm:flex">
                <NotificationCenter portal="customer" />
                <Button type="button" variant="ghost" size="sm" asChild>
                  <Link href="/account">
                    <User className="text-primary h-4 w-4" aria-hidden="true" />
                    <span className="max-w-32 truncate">
                      {user.displayName ?? user.firstName ?? 'Account'}
                    </span>
                  </Link>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void handleCustomerSignOut()}
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden md:inline">Sign Out</span>
                </Button>
              </div>
            ) : isAdmin ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                asChild
                className="hidden sm:inline-flex"
              >
                <Link href="/admin">
                  <Shield className="h-4 w-4" aria-hidden="true" />
                  Admin Console
                </Link>
              </Button>
            ) : isEmployee ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                asChild
                className="hidden sm:inline-flex"
              >
                <Link href="/employee">Employee Portal</Link>
              </Button>
            ) : null
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Button type="button" variant="ghost" size="sm" asChild>
                <Link href="/login">Sign In</Link>
              </Button>
              <Button type="button" size="sm" asChild>
                <Link href="/register">Create Account</Link>
              </Button>
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Open navigation menu"
            aria-expanded={mobileMenuOpen}
            className="lg:hidden"
            onClick={() => setMobileMenuOpen(true)}
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only">Menu</span>
          </Button>
        </div>
      </div>

      {/* Compact mobile quick bar */}
      <div className="border-border/60 flex items-center justify-between gap-2 border-t px-4 py-2 sm:hidden">
        <BranchSelector compact className="flex-1" />
        {isAuthenticated && isCustomer ? (
          <div className="flex items-center gap-1">
            <NotificationCenter portal="customer" />
            <Button type="button" variant="outline" size="xs" asChild>
              <Link href="/account">Account</Link>
            </Button>
          </div>
        ) : (
          <Button type="button" size="xs" asChild>
            <Link href="/login">Sign In</Link>
          </Button>
        )}
      </div>

      <Dialog open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Clapperboard className="text-primary h-5 w-5" aria-hidden="true" />
              Scenovix Navigation
            </DialogTitle>
            <DialogDescription>
              Browse movies, cinema branches, and your customer account.
            </DialogDescription>
          </DialogHeader>

          <nav aria-label="Mobile customer navigation" className="grid gap-1.5">
            {NAV_LINKS.map((link) => {
              const Icon = link.icon;
              const active = link.matchPrefix
                ? pathname === link.href || pathname.startsWith(`${link.href}/`)
                : pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground'
                      : 'text-foreground hover:bg-accent',
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{link.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="border-border/80 space-y-3 border-t pt-4">
            <BranchSelector className="w-full" />

            {isAuthenticated && user ? (
              isCustomer ? (
                <div className="grid gap-2">
                  <Button type="button" variant="outline" className="w-full justify-start" asChild>
                    <Link href="/account" onClick={() => setMobileMenuOpen(false)}>
                      <User className="h-4 w-4" aria-hidden="true" />
                      My Account ({user.displayName ?? user.firstName})
                    </Link>
                  </Button>
                  <Button
                    type="button"
                    variant="destructive"
                    className="w-full justify-start"
                    onClick={() => void handleCustomerSignOut()}
                  >
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    Sign Out
                  </Button>
                </div>
              ) : (
                <Button type="button" variant="outline" className="w-full" asChild>
                  <Link
                    href={isAdmin ? '/admin' : '/employee'}
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    Open Staff Portal
                  </Link>
                </Button>
              )
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Button type="button" variant="outline" asChild>
                  <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                    Sign In
                  </Link>
                </Button>
                <Button type="button" asChild>
                  <Link href="/register" onClick={() => setMobileMenuOpen(false)}>
                    Create Account
                  </Link>
                </Button>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </header>
  );
}
