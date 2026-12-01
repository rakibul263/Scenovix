import type { Metadata } from 'next';

import { MovieCatalogueView } from '@/components/catalogue/movie-catalogue-view';

export const metadata: Metadata = {
  title: 'Now Showing',
  description:
    'Discover films currently showing across Scenovix cinemas and view live screening times.',
  alternates: {
    canonical: '/now-showing',
  },
};

export default function NowShowingPage() {
  return (
    <MovieCatalogueView
      heading="Now Showing in Cinemas"
      subheading="Explore films currently screening with published showtimes across active branches."
      endpoint="/public/movies/now-showing"
      defaultStatus="NOW_SHOWING"
      showStatusFilter={false}
    />
  );
}
