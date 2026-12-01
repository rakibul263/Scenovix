'use client';

import { useParams } from 'next/navigation';

import { AdminShell } from '@/components/admin/admin-shell';
import {
  type AnalyticsTabKey,
  AnalyticsWorkspace,
} from '@/components/analytics/analytics-workspace';

const VALID_ADMIN_TABS: readonly AnalyticsTabKey[] = [
  'overview',
  'revenue',
  'branches',
  'movies',
  'showtimes',
  'bookings',
  'payments',
  'refunds',
  'cashiers',
  'checkins',
  'exports',
];

export default function AdminAnalyticsTabPage() {
  const params = useParams<{ tab?: string }>();
  const rawTab = params?.tab as AnalyticsTabKey | undefined;
  const initialTab: AnalyticsTabKey =
    rawTab && VALID_ADMIN_TABS.includes(rawTab) ? rawTab : 'overview';

  return (
    <AdminShell
      title="Company-Wide Analytics"
      subtitle="Multi-branch financial KPIs, occupancy, conversion funnels, cashiers, and entry attendance."
    >
      <AnalyticsWorkspace scope="admin" initialTab={initialTab} />
    </AdminShell>
  );
}
