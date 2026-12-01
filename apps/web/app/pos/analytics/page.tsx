'use client';

import { BarChart3 } from 'lucide-react';

import { AnalyticsWorkspace } from '@/components/analytics/analytics-workspace';

export default function PosAnalyticsPage() {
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
      <AnalyticsWorkspace scope="pos" initialTab="overview" />
    </div>
  );
}
