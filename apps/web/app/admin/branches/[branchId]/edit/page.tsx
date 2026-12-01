'use client';

import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

import { AdminShell } from '@/components/admin/admin-shell';
import { BranchForm } from '@/components/admin/branch-form';
import { EmptyStateCard } from '@/components/admin/status-badges';
import { Button } from '@/components/ui/button';
import { useAdminBranch } from '@/hooks/use-admin';

export default function AdminEditBranchPage() {
  const params = useParams<{ branchId: string }>();
  const branchId = params?.branchId ?? '';
  const branchQuery = useAdminBranch(branchId);

  return (
    <AdminShell
      title={branchQuery.data ? `Edit ${branchQuery.data.name}` : 'Edit Branch'}
      subtitle="Update contact details, location, operating hours, and manager assignment."
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href={branchId ? `/admin/branches/${branchId}` : '/admin/branches'}>
            <ArrowLeft className="h-4 w-4" />
            Back to Branch
          </Link>
        </Button>
      }
    >
      {branchQuery.isLoading ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-20 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Loading branch configuration...</span>
        </div>
      ) : branchQuery.isError || !branchQuery.data ? (
        <EmptyStateCard
          title="Branch not found"
          description={branchQuery.error?.message || 'Unable to load branch configuration.'}
        />
      ) : (
        <BranchForm mode="edit" initialBranch={branchQuery.data} />
      )}
    </AdminShell>
  );
}
