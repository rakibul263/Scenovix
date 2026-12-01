'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';

import { AdminShell } from '@/components/admin/admin-shell';
import { BranchForm } from '@/components/admin/branch-form';
import { Button } from '@/components/ui/button';

export default function AdminNewBranchPage() {
  return (
    <AdminShell
      title="Create Cinema Branch"
      subtitle="Register a new branch with regional settings, operating hours, and optional manager onboarding."
      actions={
        <Button variant="outline" size="sm" asChild>
          <Link href="/admin/branches">
            <ArrowLeft className="h-4 w-4" />
            Back to Branches
          </Link>
        </Button>
      }
    >
      <BranchForm mode="create" />
    </AdminShell>
  );
}
