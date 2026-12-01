'use client';

import { CalendarDays, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import {
  type ShowtimeFilterState,
  ShowtimeTable,
} from '@/components/admin/showtimes/showtime-table';
import { Button } from '@/components/ui/button';
import { useAdminShowtimes } from '@/hooks/use-movies-showtimes';

export default function AdminShowtimesPage() {
  const [filters, setFilters] = useState<ShowtimeFilterState>({
    branchId: '',
    cinemaId: '',
    movieId: '',
    status: '',
    page: 1,
  });

  const showtimesQuery = useAdminShowtimes({
    page: filters.page,
    limit: 20,
    branchId: filters.branchId,
    cinemaId: filters.cinemaId,
    movieId: filters.movieId,
    status: filters.status,
  });

  return (
    <AdminShell
      title="Showtime Scheduling"
      subtitle="Schedule conflict-free screenings bound to immutable published screen layout snapshots."
      actions={
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/admin/showtimes/calendar">
              <CalendarDays className="h-4 w-4" />
              Calendar View
            </Link>
          </Button>
          <Button type="button" size="sm" asChild>
            <Link href="/admin/showtimes/new">
              <Plus className="h-4 w-4" />
              Schedule Showtime
            </Link>
          </Button>
        </div>
      }
    >
      <ShowtimeTable
        data={showtimesQuery.data}
        isLoading={showtimesQuery.isLoading}
        filters={filters}
        onFiltersChange={setFilters}
      />
    </AdminShell>
  );
}
