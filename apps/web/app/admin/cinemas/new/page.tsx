'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

import { AdminShell } from '@/components/admin/admin-shell';
import { CinemaForm } from '@/components/admin/cinema/cinema-form';
import { Button } from '@/components/ui/button';

export default function AdminNewCinemaPage() {
  return (
    <AdminShell
      title="Create Cinema"
      subtitle="Register a cinema hall or auditorium complex inside an operational branch."
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/cinemas">
            <ArrowLeft className="h-4 w-4" />
            All Cinemas
          </Link>
        </Button>
      }
    >
      <CinemaForm mode="create" />
    </AdminShell>
  );
}
