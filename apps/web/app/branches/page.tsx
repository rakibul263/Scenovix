import type { Metadata } from 'next';

import { BranchesDirectoryView } from '@/components/catalogue/branches-directory-view';

export const metadata: Metadata = {
  title: 'Cinema Branches',
  description:
    'Explore active Scenovix cinema branches, venue addresses, local operating hours, auditoriums, and showtimes.',
  alternates: {
    canonical: '/branches',
  },
};

export default function BranchesDirectoryPage() {
  return <BranchesDirectoryView />;
}
