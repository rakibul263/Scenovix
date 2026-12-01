'use client';

import { AuthPortal, EMPLOYEE_ROLE_CODES } from '@scenovix/shared';
import Link from 'next/link';

import { AuthGuard } from '@/components/auth/auth-guard';
import { SessionStatusView } from '@/components/auth/session-status-view';
import { Button } from '@/components/ui/button';

export default function EmployeePortalPage() {
  return (
    <AuthGuard portal={AuthPortal.Employee} allowedRoles={EMPLOYEE_ROLE_CODES}>
      <div className="space-y-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900/60 px-6 py-4">
          <div>
            <p className="text-sm font-medium text-white">Branch Box Office & Counter POS</p>
            <p className="text-xs text-zinc-400">
              Launch your assigned branch POS terminal for walk-in sales, shifts, and receipts.
            </p>
          </div>
          <Button asChild>
            <Link href="/pos/dashboard">Open Branch POS</Link>
          </Button>
        </div>
        <SessionStatusView
          portal={AuthPortal.Employee}
          portalLabel="Branch Staff"
          title="Branch Staff Session"
        />
      </div>
    </AuthGuard>
  );
}
