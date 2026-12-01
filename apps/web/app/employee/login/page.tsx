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
    />
  );
}
