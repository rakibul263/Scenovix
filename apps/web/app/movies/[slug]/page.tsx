import type { PublicMovieDetailDto } from '@scenovix/shared';
import type { Metadata } from 'next';

import { MovieDetailClient } from '@/components/catalogue/movie-detail-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

async function fetchPublicMovieMetadata(slug: string): Promise<PublicMovieDetailDto | null> {
  try {
    const response = await fetch(`${API_BASE_URL}/public/movies/${encodeURIComponent(slug)}`, {
      next: { revalidate: 60 },
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as { data?: PublicMovieDetailDto };
    return payload.data ?? null;
  } catch {
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const movie = await fetchPublicMovieMetadata(slug);

  if (!movie) {
    return {
      title: 'Movie Details',
      description: 'View film information, cinema branch availability, and showtimes on Scenovix.',
    };
  }

  const description =
    movie.description ??
    `Watch ${movie.title} (${movie.durationMinutes} min, ${movie.language}) across Scenovix cinemas.`;

  return {
    title: movie.title,
    description,
    alternates: {
      canonical: `/movies/${movie.slug}`,
    },
    openGraph: {
      title: `${movie.title} — Scenovix Cinemas`,
      description,
      images: movie.posterUrl ? [{ url: movie.posterUrl, alt: movie.title }] : undefined,
    },
  };
}

export default async function PublicMovieDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <MovieDetailClient slug={slug} />;
}
