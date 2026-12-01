'use client';

import { ArrowLeft, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { Suspense } from 'react';

import { MovieDetails } from '@/components/catalogue/movie-details';
import { CustomerShell } from '@/components/customer/customer-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useCustomerMovieDetail } from '@/hooks/use-customer-experience';

export function MovieDetailClient({ slug }: { slug: string }) {
  const query = useCustomerMovieDetail(slug);

  if (query.isLoading) {
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6" aria-busy="true">
          <div className="grid gap-8 md:grid-cols-[240px_1fr]">
            <div className="bg-muted/60 aspect-[2/3] w-48 animate-pulse rounded-xl md:w-60" />
            <div className="space-y-4">
              <div className="bg-muted/60 h-10 w-2/3 animate-pulse rounded" />
              <div className="bg-muted/60 h-24 w-full animate-pulse rounded" />
              <div className="bg-muted/60 h-40 w-full animate-pulse rounded" />
            </div>
          </div>
        </main>
      </CustomerShell>
    );
  }

  if (query.isError || !query.data) {
    const statusCode = (query.error as { statusCode?: number } | null)?.statusCode;
    const isNotFound = statusCode === 404 || !query.isError;
    return (
      <CustomerShell>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-12 sm:px-6">
          <Card>
            <CardContent className="space-y-4 py-16 text-center">
              <h1 className="text-lg font-semibold">
                {isNotFound ? 'Movie not found' : 'Unable to load movie details'}
              </h1>
              <p className="text-muted-foreground text-sm">
                {isNotFound
                  ? 'This title is either unavailable or not currently published in our public catalogue.'
                  : 'There was a network error while loading this film. Please retry.'}
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                {!isNotFound ? (
                  <Button type="button" size="sm" onClick={() => void query.refetch()}>
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Retry
                  </Button>
                ) : null}
                <Button type="button" variant="outline" size="sm" asChild>
                  <Link href="/movies">
                    <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                    Back to Movie Catalogue
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </main>
      </CustomerShell>
    );
  }

  return (
    <Suspense fallback={null}>
      <MovieDetails movie={query.data} />
    </Suspense>
  );
}
