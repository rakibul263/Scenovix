'use client';

import { formatMoney } from '@scenovix/shared';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  MailWarning,
  ShieldCheck,
  Ticket,
  User,
} from 'lucide-react';
import Link from 'next/link';

import { BookingStatusBadge } from '@/components/checkout/booking-status-badge';
import { CustomerAccountShell } from '@/components/customer/customer-account-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCustomerBookings } from '@/hooks/use-customer-bookings';
import { useCustomerProfile } from '@/hooks/use-customer-experience';
import { useAuth } from '@/providers/auth-provider';

export default function CustomerAccountPage() {
  const { user } = useAuth();
  const profileQuery = useCustomerProfile();
  const bookingsQuery = useCustomerBookings({ page: 1, limit: 3 });
  const profile = profileQuery.data;
  const recentBookings = bookingsQuery.data?.items ?? [];

  const displayName =
    profile?.displayName ??
    user?.displayName ??
    (`${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim() || user?.email || 'Guest Member');

  const email = profile?.email ?? user?.email ?? null;
  const phone = profile?.phone ?? user?.phone ?? null;
  const emailVerified = Boolean(profile?.emailVerifiedAt ?? user?.emailVerifiedAt);
  const firstName = profile?.firstName ?? user?.firstName ?? '';
  const lastName = profile?.lastName ?? user?.lastName ?? '';

  const completedChecks = [
    Boolean(firstName.trim()),
    Boolean(lastName.trim()),
    Boolean(email),
    Boolean(phone),
    emailVerified,
  ];
  const completionPct = Math.round(
    (completedChecks.filter(Boolean).length / completedChecks.length) * 100,
  );

  return (
    <CustomerAccountShell
      title="Customer Account"
      description="Manage your profile details, security controls, and cinema browsing experience."
    >
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <User className="text-primary h-4 w-4" aria-hidden="true" />
              Account Identity
            </CardTitle>
            <CardDescription>Verified customer credentials</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="text-lg font-bold">{displayName}</p>
              <p className="text-muted-foreground text-xs">{email ?? phone ?? 'No email listed'}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {emailVerified ? (
                <Badge variant="secondary" className="gap-1 text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Email Verified
                </Badge>
              ) : (
                <Badge variant="outline" className="gap-1 text-amber-300">
                  <MailWarning className="h-3.5 w-3.5" aria-hidden="true" />
                  Email Verification Pending
                </Badge>
              )}
              <Badge variant="outline">
                Language: {(profile?.preferredLanguage ?? 'en').toUpperCase()}
              </Badge>
            </div>

            <div className="pt-2">
              <Button type="button" size="sm" variant="outline" asChild>
                <Link href="/account/profile">
                  Edit Profile
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="text-primary h-4 w-4" aria-hidden="true" />
              Profile Completeness
            </CardTitle>
            <CardDescription>
              Keep contact details and password security up to date before checkout launches.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Account setup</span>
                <span className="font-mono font-semibold">{completionPct}%</span>
              </div>
              <div className="bg-secondary h-2 w-full overflow-hidden rounded-full">
                <div
                  className="bg-primary h-full transition-all"
                  style={{ width: `${completionPct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" asChild>
                <Link href="/account/security">
                  Security & Sessions
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Real Booking History or Honest Empty State */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Ticket className="text-primary h-4 w-4" aria-hidden="true" />
              Recent Bookings
            </CardTitle>
            <CardDescription>
              Your reservations, payment status, and historical receipts.
            </CardDescription>
          </div>
          <Button type="button" size="xs" variant="outline" asChild>
            <Link href="/account/bookings">View All</Link>
          </Button>
        </CardHeader>
        <CardContent>
          {recentBookings.length > 0 ? (
            <div className="space-y-3">
              {recentBookings.map((item) => (
                <div
                  key={item.id}
                  className="border-border/80 bg-background/50 flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold">{item.bookingReference}</span>
                      <BookingStatusBadge status={item.status} />
                    </div>
                    <p className="font-semibold">{item.movieTitle}</p>
                    <p className="text-muted-foreground text-xs">
                      {item.branchName} · Seats: {item.seatLabels.join(', ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-bold tabular-nums">
                      {formatMoney(item.totalAmount, item.currency)}
                    </span>
                    <Button type="button" size="xs" variant="outline" asChild>
                      <Link href={`/account/bookings/${item.id}`}>Details</Link>
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="border-border/80 flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-10 text-center">
              <CalendarClock className="text-muted-foreground h-8 w-8" aria-hidden="true" />
              <div className="max-w-md space-y-1">
                <p className="text-sm font-semibold">No bookings available yet</p>
                <p className="text-muted-foreground text-xs leading-relaxed">
                  Your confirmed ticket reservations and pending checkouts will appear here once you
                  select seats and create a booking.
                </p>
              </div>
              <Button type="button" size="sm" variant="outline" asChild>
                <Link href="/movies">
                  Browse Movies &amp; Showtimes
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </CustomerAccountShell>
  );
}
