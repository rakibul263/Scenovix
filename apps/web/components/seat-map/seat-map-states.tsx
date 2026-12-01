'use client';

import { AlertTriangle, ArrowLeft, RefreshCw } from 'lucide-react';
import Link from 'next/link';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

export function SeatMapLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading seat map">
      <div className="bg-muted/60 h-24 animate-pulse rounded-xl" />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="bg-muted/60 h-[520px] animate-pulse rounded-xl" />
        <div className="space-y-4">
          <div className="bg-muted/60 h-60 animate-pulse rounded-xl" />
          <div className="bg-muted/60 h-56 animate-pulse rounded-xl" />
        </div>
      </div>
    </div>
  );
}

export function SeatMapError({
  title,
  message,
  retryable = false,
  onRetry,
  backHref = '/movies',
  backLabel = 'Back to Movie Catalogue',
}: {
  title: string;
  message: string;
  retryable?: boolean;
  onRetry?: () => void;
  backHref?: string;
  backLabel?: string;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-4 py-14 text-center">
        <AlertTriangle className="text-primary h-9 w-9" aria-hidden="true" />
        <div className="max-w-md space-y-1.5">
          <h1 className="text-lg font-bold">{title}</h1>
          <p className="text-muted-foreground text-sm">{message}</p>
        </div>
        <div className="flex flex-wrap justify-center gap-3">
          {retryable && onRetry ? (
            <Button type="button" onClick={onRetry}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry
            </Button>
          ) : null}
          <Button type="button" variant="outline" asChild>
            <Link href={backHref}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {backLabel}
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
