import type { Metadata } from 'next';

import { MovieCatalogueView } from '@/components/catalogue/movie-catalogue-view';

export const metadata: Metadata = {
  title: 'Cinema Movie Catalogue',
  description:
    'Browse all published movies across Scenovix cinema branches, filter by genre or location, and explore upcoming showtimes.',
  alternates: {
    canonical: '/movies',
  },
};

export default function PublicMoviesPage() {
  return (
    <MovieCatalogueView
      heading="Cinema Movie Catalogue"
      subheading="Browse films across all Scenovix branches, filter by genre or branch, and preview upcoming screenings."
      endpoint="/public/movies"
      showStatusFilter
    />
  );
}
