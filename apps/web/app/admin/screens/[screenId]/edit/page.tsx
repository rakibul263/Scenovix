'use client';

import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { AdminShell } from '@/components/admin/admin-shell';
import { ScreenForm } from '@/components/admin/cinema/screen-form';
import { EmptyStateCard } from '@/components/admin/status-badges';
import { Button } from '@/components/ui/button';
import { useAdminScreen } from '@/hooks/use-cinema-layouts';

export default function AdminEditScreenPage() {
  const params = useParams<{ screenId: string }>();
  const screenId = params?.screenId ?? '';
  const screenQuery = useAdminScreen(screenId);

  return (
    <AdminShell
      title={screenQuery.data ? `Edit ${screenQuery.data.name}` : 'Edit Screen'}
      subtitle="Modify screen metadata, orientation, physical screen size, and status."
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href={screenId ? `/admin/screens/${screenId}` : '/admin/screens'}>
            <ArrowLeft className="h-4 w-4" />
            Back to Screen
          </Link>
        </Button>
      }
    >
      {screenQuery.isLoading ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-20 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Loading screen...</span>
        </div>
      ) : screenQuery.isError || !screenQuery.data ? (
        <EmptyStateCard
          title="Screen not found"
          description={screenQuery.error?.message || 'Unable to load screen configuration.'}
        />
      ) : (
        <ScreenForm mode="edit" initialScreen={screenQuery.data} />
      )}
    </AdminShell>
  );
}
