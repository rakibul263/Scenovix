'use client';

import { AuthPortal } from '@scenovix/shared';

import { PortalLoginForm } from '@/components/auth/portal-login-form';

export default function CustomerLoginPage() {
  return (
    <PortalLoginForm
      portal={AuthPortal.Customer}
      portalLabel="Customer"
      title="Welcome back"
      description="Sign in to book seats and view your tickets."
      endpointPath="/auth/customer/login"
      showCustomerLinks
      devQuickAccounts={[
        {
          label: 'Demo Customer (Ayan Rahman)',
          identifier: 'customer@scenovix.local',
          password: 'Shuvo@206',
        },
      ]}
    />
  );
}
