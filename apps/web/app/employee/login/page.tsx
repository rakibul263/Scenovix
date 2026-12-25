'use client';

import { AuthPortal } from '@scenovix/shared';

import { PortalLoginForm } from '@/components/auth/portal-login-form';

export default function EmployeeLoginPage() {
  return (
    <PortalLoginForm
      portal={AuthPortal.Employee}
      portalLabel="Branch Staff"
      title="Employee sign in"
      description="Sign in with your individual branch staff account."
      endpointPath="/auth/employee/login"
      identifierLabel="Staff email or phone"
      identifierPlaceholder="staff@scenovix.local"
      devQuickAccounts={[
        {
          label: 'Bashundhara Manager (BR-01)',
          identifier: 'manager.br01@scenovix.local',
          password: 'Shuvo@206',
        },
        {
          label: 'Bashundhara Cashier / POS (BR-01)',
          identifier: 'cashier.br01@scenovix.local',
          password: 'Shuvo@206',
        },
        {
          label: 'Banani Manager (BR-02)',
          identifier: 'manager.br02@scenovix.local',
          password: 'Shuvo@206',
        },
        {
          label: 'Banani Cashier / POS (BR-02)',
          identifier: 'cashier.br02@scenovix.local',
          password: 'Shuvo@206',
        },
      ]}
    />
  );
}
