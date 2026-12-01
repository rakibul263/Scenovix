'use client';

import type { MovieStatusValue } from '@scenovix/shared';
import {
  ArrowLeft,
  Building2,
  CalendarClock,
  Clock,
  Edit3,
  Globe2,
  PlayCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { AdminShell } from '@/components/admin/admin-shell';
import { MoviePoster } from '@/components/admin/movies/movie-poster';
import {
  BranchMovieStatusBadge,
  MovieStatusBadge,
} from '@/components/admin/movies/movie-status-badge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { useAdminMovie, useUpdateMovieStatus } from '@/hooks/use-movies-showtimes';

export default function AdminMovieDetailsPage() {
  const params = useParams<{ movieId: string }>();
  const movieId = params.movieId;
  const { toast } = useToast();
  const movieQuery = useAdminMovie(movieId);
  const statusMutation = useUpdateMovieStatus(movieId);

  const movie = movieQuery.data;

  const handleStatusChange = async (nextStatus: MovieStatusValue) => {
    try {
      await statusMutation.mutateAsync(nextStatus);
      toast({
        variant: 'success',
        title: 'Status updated',
        description: `Movie status set to ${nextStatus.replace(/_/g, ' ')}.`,
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Transition failed',
        description: error instanceof Error ? error.message : 'Unable to transition movie status.',
      });
    }
  };

  return (
    <AdminShell
      title={movie?.title ?? 'Movie Details'}
      subtitle={
        movie ? `Slug: ${movie.slug} · ${movie.durationMinutes} min` : 'Loading movie metadata...'
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/admin/movies">
              <ArrowLeft className="h-4 w-4" />
              All Movies
            </Link>
          </Button>
          {movie ? (
            <>
              <Button type="button" variant="outline" size="sm" asChild>
                <Link href={`/admin/movies/${movie.id}/branches`}>
                  <Building2 className="h-4 w-4" />
                  Branch Availability
                </Link>
              </Button>
              <Button type="button" variant="outline" size="sm" asChild>
                <Link href={`/admin/showtimes/new?movieId=${movie.id}`}>
                  <CalendarClock className="h-4 w-4" />
                  Schedule Showtime
                </Link>
              </Button>
              <Button type="button" size="sm" asChild>
                <Link href={`/admin/movies/${movie.id}/edit`}>
                  <Edit3 className="h-4 w-4" />
                  Edit Movie
                </Link>
              </Button>
            </>
          ) : null}
        </div>
      }
    >
      {movieQuery.isLoading || !movie ? (
        <Card>
          <CardContent className="text-muted-foreground py-12 text-center text-sm">
            {movieQuery.isLoading ? 'Loading movie record...' : 'Movie not found.'}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
            <MoviePoster
              src={movie.posterUrl}
              alt={movie.title}
              className="aspect-[2/3] w-full max-w-56"
            />
            <Card>
              <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle className="text-xl">{movie.title}</CardTitle>
                    <MovieStatusBadge status={movie.status} />
                  </div>
                  {movie.originalTitle && movie.originalTitle !== movie.title ? (
                    <CardDescription>Original Title: {movie.originalTitle}</CardDescription>
                  ) : null}
                  <div className="text-muted-foreground flex flex-wrap items-center gap-4 pt-1 text-xs">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" />
                      {movie.durationMinutes} min
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Globe2 className="h-3.5 w-3.5" />
                      {movie.language}
                    </span>
                    {movie.ageRating ? (
                      <Badge variant="outline">
                        {movie.ageRating}
                        {movie.ageRatingSystem ? ` (${movie.ageRatingSystem})` : ''}
                      </Badge>
                    ) : null}
                  </div>
                </div>

                {movie.allowedStatusTransitions.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {movie.allowedStatusTransitions.map((nextStatus) => (
                      <Button
                        key={nextStatus}
                        type="button"
                        size="xs"
                        variant={nextStatus === 'ARCHIVED' ? 'ghost' : 'outline'}
                        disabled={statusMutation.isPending}
                        onClick={() => void handleStatusChange(nextStatus)}
                      >
                        Set {nextStatus.replace(/_/g, ' ')}
                      </Button>
                    ))}
                  </div>
                ) : null}
              </CardHeader>
              <CardContent className="space-y-4">
                {movie.description ? (
                  <p className="text-sm font-medium">{movie.description}</p>
                ) : null}
                {movie.fullSynopsis ? (
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    {movie.fullSynopsis}
                  </p>
                ) : null}

                <div className="grid gap-3 border-t pt-4 text-xs sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <span className="text-muted-foreground">Director:</span>{' '}
                    <span className="font-medium">{movie.director || 'Not specified'}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Release Date:</span>{' '}
                    <span className="font-medium">{movie.releaseDate || 'TBD'}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Country:</span>{' '}
                    <span className="font-medium">
                      {movie.productionCountry || 'Not specified'}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Audio:</span>{' '}
                    <span className="font-medium">
                      {movie.audioLanguages.length > 0
                        ? movie.audioLanguages.join(', ')
                        : movie.language}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Subtitles:</span>{' '}
                    <span className="font-medium">
                      {movie.subtitleLanguages.length > 0
                        ? movie.subtitleLanguages.join(', ')
                        : 'None configured'}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Total Showtimes:</span>{' '}
                    <span className="font-medium">{movie.showtimeCount}</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-1">
                  {movie.genres.map((g) => (
                    <Badge key={g.id} variant="secondary">
                      {g.name}
                    </Badge>
                  ))}
                  {movie.trailerUrl ? (
                    <Button type="button" size="xs" variant="outline" asChild>
                      <a href={movie.trailerUrl} target="_blank" rel="noreferrer">
                        <PlayCircle className="h-3.5 w-3.5" />
                        Watch Trailer
                      </a>
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">
                  Cast & Crew ({movie.castAndCrew.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {movie.castAndCrew.length === 0 ? (
                  <p className="text-muted-foreground text-sm">No structured credits recorded.</p>
                ) : (
                  <div className="space-y-2.5">
                    {movie.castAndCrew.map((member) => (
                      <div
                        key={member.id}
                        className="border-border/60 flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                      >
                        <div>
                          <p className="font-medium">{member.personName}</p>
                          <p className="text-muted-foreground text-xs">
                            {member.creditType} · {member.roleType}
                            {member.characterName ? ` as ${member.characterName}` : ''}
                          </p>
                        </div>
                        <Badge variant="outline" className="text-[10px]">
                          #{member.billingOrder + 1}
                        </Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <div>
                  <CardTitle className="text-base">
                    Branch Assignments ({movie.assignedBranchCount} active)
                  </CardTitle>
                  <CardDescription>Regional publication and showtime counts.</CardDescription>
                </div>
                <Button type="button" size="xs" variant="outline" asChild>
                  <Link href={`/admin/movies/${movie.id}/branches`}>Configure</Link>
                </Button>
              </CardHeader>
              <CardContent>
                {movie.branchAssignments.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    Not assigned to any branch yet. Assign branches before scheduling showtimes.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {movie.branchAssignments.map((assignment) => (
                      <div
                        key={assignment.id}
                        className="border-border/60 flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                      >
                        <div>
                          <p className="font-medium">
                            {assignment.branchName}{' '}
                            <span className="text-muted-foreground font-mono text-xs">
                              ({assignment.branchCode})
                            </span>
                          </p>
                          <p className="text-muted-foreground text-xs">
                            {assignment.showtimeCount} showtime(s) ·{' '}
                            {assignment.isAvailable ? 'Available' : 'Unavailable'}
                          </p>
                        </div>
                        <BranchMovieStatusBadge status={assignment.branchStatus} />
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
