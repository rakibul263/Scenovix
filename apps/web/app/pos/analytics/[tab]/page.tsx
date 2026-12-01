'use client';

import { BarChart3 } from 'lucide-react';
import { useParams } from 'next/navigation';

import {
  type AnalyticsTabKey,
  AnalyticsWorkspace,
} from '@/components/analytics/analytics-workspace';

const VALID_POS_TABS: readonly AnalyticsTabKey[] = [
  'overview',
  'revenue',
  'movies',
  'showtimes',
  'bookings',
  'payments',
  'refunds',
  'cashiers',
  'checkins',
  'exports',
];

export default function PosAnalyticsTabPage() {
  const params = useParams<{ tab?: string }>();
  const rawTab = params?.tab as AnalyticsTabKey | undefined;
  const initialTab: AnalyticsTabKey =
    rawTab && VALID_POS_TABS.includes(rawTab) ? rawTab : 'overview';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
          <BarChart3 className="h-5 w-5 text-rose-400" />
          Branch Analytics & BI Reports
        </h1>
        <p className="text-sm text-zinc-400">
          Authoritative financial, occupancy, cashier reconciliation, and check-in metrics scoped
          strictly to your assigned branch.
        </p>
      </div>
      <AnalyticsWorkspace scope="pos" initialTab={initialTab} />
    </div>
  );
}
