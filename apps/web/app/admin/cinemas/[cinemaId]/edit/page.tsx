'use client';

import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { AdminShell } from '@/components/admin/admin-shell';
import { CinemaForm } from '@/components/admin/cinema/cinema-form';
import { EmptyStateCard } from '@/components/admin/status-badges';
import { Button } from '@/components/ui/button';
import { useAdminCinema } from '@/hooks/use-cinema-layouts';

export default function AdminEditCinemaPage() {
  const params = useParams<{ cinemaId: string }>();
  const cinemaId = params?.cinemaId ?? '';
  const cinemaQuery = useAdminCinema(cinemaId);

  return (
    <AdminShell
      title={cinemaQuery.data ? `Edit ${cinemaQuery.data.name}` : 'Edit Cinema'}
      subtitle="Update cinema hall identity, branch wing location, and status."
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href={cinemaId ? `/admin/cinemas/${cinemaId}` : '/admin/cinemas'}>
            <ArrowLeft className="h-4 w-4" />
            Back to Cinema
          </Link>
        </Button>
      }
    >
      {cinemaQuery.isLoading ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-20 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Loading cinema...</span>
        </div>
      ) : cinemaQuery.isError || !cinemaQuery.data ? (
        <EmptyStateCard
          title="Cinema not found"
          description={cinemaQuery.error?.message || 'Unable to load cinema details.'}
        />
      ) : (
        <CinemaForm mode="edit" initialCinema={cinemaQuery.data} />
      )}
    </AdminShell>
  );
}
