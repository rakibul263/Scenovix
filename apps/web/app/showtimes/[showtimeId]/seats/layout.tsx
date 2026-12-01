import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Select Seats',
  robots: {
    index: false,
    follow: false,
  },
};

export default function ShowtimeSeatsLayout({ children }: { children: ReactNode }) {
  return children;
}
