'use client';

import { AuthPortal } from '@scenovix/shared';

import { PortalLoginForm } from '@/components/auth/portal-login-form';

export default function AdminLoginPage() {
  return (
    <PortalLoginForm
      portal={AuthPortal.Admin}
      portalLabel="Super Admin"
      title="Super Admin sign in"
      description="Restricted platform administration portal."
      endpointPath="/auth/admin/login"
      identifierLabel="Admin email"
      identifierPlaceholder="superadmin@scenovix.local"
      devQuickAccounts={[
        {
          label: 'Super Admin',
          identifier: 'superadmin@scenovix.local',
          password: 'Shuvo@206',
        },
      ]}
    />
  );
}
