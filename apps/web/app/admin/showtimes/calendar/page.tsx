'use client';

import { ArrowLeft, Plus } from 'lucide-react';
import Link from 'next/link';

import { AdminShell } from '@/components/admin/admin-shell';
import { ShowtimeCalendar } from '@/components/admin/showtimes/showtime-calendar';
import { Button } from '@/components/ui/button';

export default function AdminShowtimeCalendarPage() {
  return (
    <AdminShell
      title="Showtime Calendar"
      subtitle="Inspect daily, weekly, and monthly schedules across all branches, cinemas, and screens."
      actions={
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/admin/showtimes">
              <ArrowLeft className="h-4 w-4" />
              List View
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
      <ShowtimeCalendar />
    </AdminShell>
  );
}
