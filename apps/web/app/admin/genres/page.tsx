'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

import { AdminShell } from '@/components/admin/admin-shell';
import { GenreManager } from '@/components/admin/movies/genre-manager';
import { Button } from '@/components/ui/button';

export default function AdminGenresPage() {
  return (
    <AdminShell
      title="Genre Management"
      subtitle="Create, edit, and archive reusable movie genres across all branches and customer filters."
      actions={
        <Button type="button" variant="outline" size="sm" asChild>
          <Link href="/admin/movies">
            <ArrowLeft className="h-4 w-4" />
            Movie Catalogue
          </Link>
        </Button>
      }
    >
      <GenreManager />
    </AdminShell>
  );
}
