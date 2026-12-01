'use client';

import { AdminShell } from '@/components/admin/admin-shell';
import { SeatCategoryManager } from '@/components/admin/cinema/seat-category-manager';

export default function AdminSeatCategoriesPage() {
  return (
    <AdminShell
      title="Seat Categories"
      subtitle="Define reusable pricing classifications, category colors, and accessibility defaults."
    >
      <SeatCategoryManager />
    </AdminShell>
  );
}
