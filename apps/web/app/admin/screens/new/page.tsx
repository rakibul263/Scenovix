'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { ScreenForm } from '@/components/admin/cinema/screen-form';
import { Button } from '@/components/ui/button';

function NewScreenFormWrapper() {
  const searchParams = useSearchParams();
  const branchId = searchParams.get('branchId') ?? undefined;
  const cinemaId = searchParams.get('cinemaId') ?? undefined;

  return <ScreenForm mode="create" defaultBranchId={branchId} defaultCinemaId={cinemaId} />;
}

export default function AdminNewScreenPage() {
  return (
    <AdminShell
      title="Create Screen"
      subtitle="Add a projection screen inside an existing cinema hall."
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/screens">
            <ArrowLeft className="h-4 w-4" />
            All Screens
          </Link>
        </Button>
      }
    >
      <Suspense fallback={null}>
        <NewScreenFormWrapper />
      </Suspense>
    </AdminShell>
  );
}
