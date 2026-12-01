import type { Metadata } from 'next';

import { MovieCatalogueView } from '@/components/catalogue/movie-catalogue-view';

export const metadata: Metadata = {
  title: 'Coming Soon',
  description: 'Preview upcoming films releasing soon at Scenovix cinema branches.',
  alternates: {
    canonical: '/coming-soon',
  },
};

export default function ComingSoonPage() {
  return (
    <MovieCatalogueView
      heading="Coming Soon to Scenovix"
      subheading="Preview upcoming cinema releases and track branch release dates."
      endpoint="/public/movies/coming-soon"
      defaultStatus="COMING_SOON"
      showStatusFilter={false}
    />
  );
}
