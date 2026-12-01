'use client';

import { AdminShell } from '@/components/admin/admin-shell';
import { AnalyticsWorkspace } from '@/components/analytics/analytics-workspace';

export default function AdminAnalyticsPage() {
  return (
    <AdminShell
      title="Company-Wide Analytics"
      subtitle="Multi-branch financial KPIs, occupancy, conversion funnels, cashiers, and entry attendance."
    >
      <AnalyticsWorkspace scope="admin" initialTab="overview" />
    </AdminShell>
  );
}
