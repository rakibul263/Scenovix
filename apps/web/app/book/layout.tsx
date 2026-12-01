import type { Metadata } from 'next';
import type { ReactNode } from 'react';

export const metadata: Metadata = {
  title: 'Select Showtime & Continue',
  robots: {
    index: false,
    follow: false,
  },
};

export default function BookingEntryLayout({ children }: { children: ReactNode }) {
  return children;
}
