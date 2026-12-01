'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

import { AdminShell } from '@/components/admin/admin-shell';
import { MovieForm } from '@/components/admin/movies/movie-form';
import { Button } from '@/components/ui/button';

export default function AdminNewMoviePage() {
  return (
    <AdminShell
      title="Add Movie"
      subtitle="Create a new catalogue entry with structured cast & crew, genres, and verified media assets."
      actions={
        <Button type="button" variant="outline" size="sm" asChild>
          <Link href="/admin/movies">
            <ArrowLeft className="h-4 w-4" />
            Back to Movies
          </Link>
        </Button>
      }
    >
      <MovieForm />
    </AdminShell>
  );
}
