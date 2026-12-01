import type { Metadata } from 'next';

import { HomeExperience } from '@/components/customer/home-experience';

export const metadata: Metadata = {
  title: 'Home — Discover Movies & Cinema Showtimes',
  description:
    'Browse Now Showing and Coming Soon movies, explore cinema branches, and check live local showtimes on Scenovix.',
  alternates: {
    canonical: '/',
  },
};

export default function HomePage() {
  return <HomeExperience />;
}
