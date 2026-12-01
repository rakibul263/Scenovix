'use client';

import { AuthPortal } from '@scenovix/shared';

import { SessionStatusView } from '@/components/auth/session-status-view';

export default function PosProfilePage() {
  return (
    <SessionStatusView
      portal={AuthPortal.Employee}
      portalLabel="Branch POS Staff"
      title="Cashier & Staff Session Profile"
    />
  );
}
