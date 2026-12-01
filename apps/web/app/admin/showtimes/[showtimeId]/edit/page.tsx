'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { AdminShell } from '@/components/admin/admin-shell';
import { ShowtimeForm } from '@/components/admin/showtimes/showtime-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAdminShowtime } from '@/hooks/use-movies-showtimes';

export default function AdminEditShowtimePage() {
  const params = useParams<{ showtimeId: string }>();
  const query = useAdminShowtime(params.showtimeId);

  return (
    <AdminShell
      title="Edit Showtime"
      subtitle="Update start time, turnaround buffer, language, or pricing configuration with conflict protection."
      actions={
        <Button type="button" variant="outline" size="sm" asChild>
          <Link href={`/admin/showtimes/${params.showtimeId}`}>
            <ArrowLeft className="h-4 w-4" />
            Back to Showtime
          </Link>
        </Button>
      }
    >
      {query.isLoading || !query.data ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            {query.isLoading ? 'Loading showtime...' : 'Showtime not found.'}
          </CardContent>
        </Card>
      ) : (
        <ShowtimeForm initialShowtime={query.data} />
      )}
    </AdminShell>
  );
}
