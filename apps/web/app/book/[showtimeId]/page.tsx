'use client';

import { AuthPortal, RoleCode } from '@scenovix/shared';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  Globe2,
  MapPin,
  RefreshCw,
  Ticket,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { MoviePoster } from '@/components/admin/movies/movie-poster';
import { AuthGuard } from '@/components/auth/auth-guard';
import { CustomerShell } from '@/components/customer/customer-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useCustomerShowtimeDetail } from '@/hooks/use-customer-experience';
import { isValidUuid } from '@/lib/navigation-security';

function BookingEntryContent({ showtimeId }: { showtimeId: string }) {
  const validId = isValidUuid(showtimeId);
  const query = useCustomerShowtimeDetail(showtimeId);

  if (!validId) {
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
          <Card>
            <CardContent className="space-y-4 py-12 text-center">
              <AlertTriangle className="text-destructive mx-auto h-9 w-9" aria-hidden="true" />
              <h1 className="text-lg font-bold">Invalid Showtime Link</h1>
              <p className="text-muted-foreground text-sm">
                The requested showtime identifier is malformed. Please select a published showtime
                from our movie catalogue.
              </p>
              <Button type="button" variant="outline" asChild>
                <Link href="/movies">
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Browse Movies
                </Link>
              </Button>
            </CardContent>
          </Card>
        </main>
      </CustomerShell>
    );
  }

  if (query.isLoading) {
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-10 sm:px-6" aria-busy="true">
          <div className="bg-muted/60 h-44 animate-pulse rounded-xl" />
          <div className="bg-muted/60 h-56 animate-pulse rounded-xl" />
        </main>
      </CustomerShell>
    );
  }

  if (query.isError || !query.data) {
    const statusCode = (query.error as { statusCode?: number } | null)?.statusCode;
    const isUnavailable = statusCode === 404 || statusCode === 400 || !query.isError;
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
          <Card>
            <CardContent className="space-y-4 py-12 text-center">
              <AlertTriangle className="text-primary mx-auto h-9 w-9" aria-hidden="true" />
              <h1 className="text-lg font-bold">
                {isUnavailable ? 'Showtime Unavailable' : 'Unable to Verify Showtime'}
              </h1>
              <p className="text-muted-foreground text-sm">
                {isUnavailable
                  ? 'This screening is no longer published, has expired, or has been cancelled.'
                  : 'We could not validate live seat availability right now. Please retry.'}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                {!isUnavailable ? (
                  <Button type="button" onClick={() => void query.refetch()}>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Retry Verification
                  </Button>
                ) : null}
                <Button type="button" variant="outline" asChild>
                  <Link href="/movies">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Explore Movies & Showtimes
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </CustomerShell>
    );
  }

  const { showtime, movie, availability } = query.data;

  return (
    <CustomerShell>
      <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="ghost" size="sm" asChild>
            <Link
              href={`/movies/${movie.slug}?branch=${encodeURIComponent(showtime.branchId)}&date=${encodeURIComponent(showtime.localDate)}#showtimes`}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Change Showtime
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${query.isFetching ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Revalidate Availability
          </Button>
        </div>

        {/* Selected Showtime Summary */}
        <Card>
          <CardContent className="grid gap-6 pt-6 sm:grid-cols-[120px_1fr]">
            <MoviePoster
              src={movie.posterUrl}
              alt={`${movie.title} poster`}
              className="aspect-[2/3] w-28 sm:w-30"
            />

            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="font-mono text-[10px]">
                  {showtime.screenType.replace(/_/g, ' ')}
                </Badge>
                {movie.ageRating ? (
                  <Badge variant="secondary" className="font-mono text-[10px]">
                    {movie.ageRating}
                  </Badge>
                ) : null}
                <Badge
                  variant={availability.bookable ? 'secondary' : 'destructive'}
                  className="text-xs"
                >
                  {availability.bookable
                    ? availability.inventoryInitialized
                      ? `${availability.availableSeats} of ${availability.totalSeats} seats available`
                      : `${showtime.layoutTotalCapacity} hall seats ready`
                    : 'Currently Sold Out'}
                </Badge>
              </div>

              <h1 className="text-2xl font-bold tracking-tight">{movie.title}</h1>

              <div className="text-muted-foreground grid gap-1.5 text-sm sm:grid-cols-2">
                <p className="flex items-center gap-1.5">
                  <MapPin className="text-primary h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {showtime.branchName} · {showtime.cinemaName} ({showtime.screenName})
                  </span>
                </p>
                <p className="flex items-center gap-1.5">
                  <CalendarClock className="text-primary h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="font-mono">
                    {showtime.localDate} · {showtime.localStartTime} – {showtime.localEndTime}
                  </span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Clock className="text-primary h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Timezone: {showtime.branchTimezone}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Globe2 className="text-primary h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {showtime.language} · {movie.durationMinutes} min
                  </span>
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Honest Phase 9 Seat-Selection Entry Shell */}
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              {availability.bookable ? (
                <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
              ) : (
                <AlertTriangle className="text-destructive h-5 w-5" aria-hidden="true" />
              )}
              Seat Selection Entry Verified
            </CardTitle>
            <CardDescription>
              Your customer session and live screening eligibility have been confirmed against{' '}
              {showtime.branchName}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="border-border/80 bg-card/60 space-y-4 rounded-xl border p-6 text-center">
              <Ticket className="text-primary mx-auto h-8 w-8" aria-hidden="true" />
              <div className="space-y-1.5">
                <h2 className="text-base font-semibold">
                  {availability.bookable
                    ? 'Ready for Interactive Seat Selection'
                    : 'No Seats Remaining for This Screening'}
                </h2>
                <p className="text-muted-foreground mx-auto max-w-lg text-sm leading-relaxed">
                  {availability.bookable
                    ? 'Continue to our interactive seat map to preview viewing angles and place a temporary seat hold.'
                    : 'All currently sellable seats for this screening are held or sold. Pick another date or cinema branch to continue.'}
                </p>
              </div>
              {availability.bookable ? (
                <Button type="button" asChild>
                  <Link
                    href={`/showtimes/${showtimeId}/seats?branch=${encodeURIComponent(showtime.branchId)}&date=${encodeURIComponent(showtime.localDate)}&movie=${encodeURIComponent(movie.slug)}`}
                  >
                    Open Interactive Seat Map
                  </Link>
                </Button>
              ) : null}
            </div>

            <div className="flex flex-wrap justify-between gap-3">
              <Button type="button" variant="outline" asChild>
                <Link href={`/branches/${showtime.branchSlug}`}>
                  View More at {showtime.branchName}
                </Link>
              </Button>
              <Button type="button" variant="ghost" asChild>
                <Link href="/account">Go to Customer Account</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </main>
    </CustomerShell>
  );
}

export default function BookingEntryPage() {
  const params = useParams<{ showtimeId: string }>();
  return (
    <AuthGuard portal={AuthPortal.Customer} allowedRoles={[RoleCode.Customer]} preserveReturnUrl>
      <BookingEntryContent showtimeId={params.showtimeId} />
    </AuthGuard>
  );
}
