'use client';

import { AdminShell } from '@/components/admin/admin-shell';
import { AnalyticsWorkspace } from '@/components/analytics/analytics-workspace';

export default function AdminReportsExportPage() {
  return (
    <AdminShell
      title="Business Intelligence Reports & Exports"
      subtitle="Export authoritative Scenovix datasets in CSV, XLSX, and PDF formats across branches."
    >
      <AnalyticsWorkspace scope="admin" initialTab="exports" />
    </AdminShell>
  );
}
