'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { AdminShell } from '@/components/admin/admin-shell';
import { BranchMovieAssignment } from '@/components/admin/movies/branch-movie-assignment';
import { Button } from '@/components/ui/button';

export default function AdminMovieBranchesPage() {
  const params = useParams<{ movieId: string }>();

  return (
    <AdminShell
      title="Branch Movie Availability"
      subtitle="Assign regional availability windows and branch-level publication controls."
      actions={
        <Button type="button" variant="outline" size="sm" asChild>
          <Link href={`/admin/movies/${params.movieId}`}>
            <ArrowLeft className="h-4 w-4" />
            Back to Movie Details
          </Link>
        </Button>
      }
    >
      <BranchMovieAssignment movieId={params.movieId} />
    </AdminShell>
  );
}
