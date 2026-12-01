'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { ShowtimeForm } from '@/components/admin/showtimes/showtime-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';

function NewShowtimeContent() {
  const searchParams = useSearchParams();
  const defaultMovieId = searchParams.get('movieId') ?? undefined;
  return <ShowtimeForm defaultMovieId={defaultMovieId} />;
}

export default function AdminNewShowtimePage() {
  return (
    <AdminShell
      title="Schedule New Showtime"
      subtitle="Guided showtime scheduler with live screen availability, turnaround validation, and layout snapshot lock."
      actions={
        <Button type="button" variant="outline" size="sm" asChild>
          <Link href="/admin/showtimes">
            <ArrowLeft className="h-4 w-4" />
            All Showtimes
          </Link>
        </Button>
      }
    >
      <Suspense
        fallback={
          <Card>
            <CardContent className="text-muted-foreground py-10 text-center text-sm">
              Loading showtime scheduler...
            </CardContent>
          </Card>
        }
      >
        <NewShowtimeContent />
      </Suspense>
    </AdminShell>
  );
}
