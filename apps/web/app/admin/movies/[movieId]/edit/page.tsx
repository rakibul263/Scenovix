'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { AdminShell } from '@/components/admin/admin-shell';
import { MovieForm } from '@/components/admin/movies/movie-form';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useAdminMovie } from '@/hooks/use-movies-showtimes';

export default function AdminEditMoviePage() {
  const params = useParams<{ movieId: string }>();
  const movieQuery = useAdminMovie(params.movieId);

  return (
    <AdminShell
      title={`Edit Movie${movieQuery.data ? ` · ${movieQuery.data.title}` : ''}`}
      subtitle="Update catalogue metadata, genres, media assets, and structured cast/crew credits."
      actions={
        <Button type="button" variant="outline" size="sm" asChild>
          <Link href={`/admin/movies/${params.movieId}`}>
            <ArrowLeft className="h-4 w-4" />
            Back to Details
          </Link>
        </Button>
      }
    >
      {movieQuery.isLoading || !movieQuery.data ? (
        <Card>
          <CardContent className="text-muted-foreground py-10 text-center text-sm">
            {movieQuery.isLoading ? 'Loading movie...' : 'Movie not found.'}
          </CardContent>
        </Card>
      ) : (
        <MovieForm initialMovie={movieQuery.data} />
      )}
    </AdminShell>
  );
}
