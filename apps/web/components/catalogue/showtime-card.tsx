'use client';

import { formatMoney, type PublicShowtimeDto } from '@scenovix/shared';
import { Clock, Globe2, MapPin, Ticket } from 'lucide-react';
import Link from 'next/link';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export function ShowtimeCard({
  showtime,
  movieTitle,
  movieSlug,
  hideBranchName = false,
}: {
  showtime: PublicShowtimeDto;
  movieTitle?: string;
  movieSlug?: string;
  hideBranchName?: boolean;
}) {
  const hasLiveSeats = typeof showtime.availableSeats === 'number';
  const soldOut = hasLiveSeats && (showtime.availableSeats ?? 0) <= 0;
  const bookable = ['PUBLISHED', 'ACTIVE'].includes(showtime.status) && !soldOut;

  const query = new URLSearchParams({
    branch: showtime.branchId,
    date: showtime.localDate,
  });
  if (movieSlug) {
    query.set('movie', movieSlug);
  }
  const entryHref = `/showtimes/${showtime.id}/seats?${query.toString()}`;

  return (
    <div className="border-border/80 bg-card/70 hover:border-border flex flex-col justify-between gap-4 rounded-xl border p-4 transition-colors">
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono text-base font-bold tracking-tight">
              {showtime.localStartTime} – {showtime.localEndTime}
            </p>
            <p className="text-muted-foreground flex items-center gap-1 text-[11px]">
              <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>
                {showtime.localDate} ({showtime.branchTimezone})
              </span>
            </p>
          </div>
          <Badge variant="outline" className="shrink-0 font-mono text-[10px]">
            {showtime.screenType.replace(/_/g, ' ')}
          </Badge>
        </div>

        {movieTitle ? <p className="line-clamp-1 text-sm font-semibold">{movieTitle}</p> : null}

        <div className="space-y-0.5">
          {!hideBranchName ? (
            <p className="flex items-center gap-1.5 text-sm font-medium">
              <MapPin className="text-primary h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{showtime.branchName}</span>
            </p>
          ) : null}
          <p className="text-muted-foreground text-xs">
            {showtime.cinemaName} · {showtime.screenName}
          </p>
          <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
            <Globe2 className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              {showtime.language}
              {showtime.subtitleLanguage ? ` · Sub: ${showtime.subtitleLanguage}` : ''}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {hasLiveSeats ? (
            <Badge
              variant={soldOut ? 'destructive' : 'secondary'}
              className="text-[11px] font-medium"
            >
              {soldOut ? 'Sold Out' : `${showtime.availableSeats} seats available`}
            </Badge>
          ) : (
            <Badge variant="secondary" className="text-[11px] font-normal">
              {showtime.layoutTotalCapacity} seats in hall
            </Badge>
          )}
          {showtime.basePrice ? (
            <span className="text-foreground/90 font-mono text-xs font-medium tabular-nums">
              From {formatMoney(showtime.basePrice, showtime.pricingCurrency)}
            </span>
          ) : null}
        </div>
      </div>

      {bookable ? (
        <Button type="button" size="sm" className="w-full" asChild>
          <Link href={entryHref}>
            <Ticket className="h-4 w-4" aria-hidden="true" />
            Choose Seats
          </Link>
        </Button>
      ) : (
        <Button type="button" size="sm" variant="secondary" className="w-full" disabled>
          {soldOut ? 'Sold Out' : 'Unavailable'}
        </Button>
      )}
    </div>
  );
}
