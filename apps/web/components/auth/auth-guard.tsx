'use client';

import type { AuthPortal, RoleCode } from '@scenovix/shared';
import { Loader2 } from 'lucide-react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { type ReactNode, Suspense, useEffect } from 'react';

import { sanitizeInternalRedirectPath } from '@/lib/navigation-security';
import { getDefaultRouteForUser, getLoginRouteForPortal, useAuth } from '@/providers/auth-provider';

interface AuthGuardProps {
  portal: AuthPortal;
  allowedRoles: readonly RoleCode[];
  preserveReturnUrl?: boolean;
  children: ReactNode;
}

function AuthGuardInner({
  portal,
  allowedRoles,
  preserveReturnUrl = false,
  children,
}: AuthGuardProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { isAuthenticated, isRestoring, user } = useAuth();

  const hasAllowedRole = Boolean(user && allowedRoles.some((role) => user.roles.includes(role)));

  useEffect(() => {
    if (isRestoring) {
      return;
    }

    if (!isAuthenticated || !user) {
      const loginRoute = getLoginRouteForPortal(portal);
      if (preserveReturnUrl && pathname) {
        const qs = searchParams.toString();
        const candidate = `${pathname}${qs ? `?${qs}` : ''}`;
        const safeNext = sanitizeInternalRedirectPath(candidate, '');
        if (safeNext) {
          router.replace(`${loginRoute}?next=${encodeURIComponent(safeNext)}`);
          return;
        }
      }
      router.replace(loginRoute);
      return;
    }

    if (!hasAllowedRole) {
      router.replace(getDefaultRouteForUser(user));
    }
  }, [
    hasAllowedRole,
    isAuthenticated,
    isRestoring,
    pathname,
    portal,
    preserveReturnUrl,
    router,
    searchParams,
    user,
  ]);

  if (isRestoring || !isAuthenticated || !user || !hasAllowedRole) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="text-muted-foreground flex items-center gap-2.5 text-sm">
          <Loader2 className="text-primary h-4 w-4 animate-spin" aria-hidden="true" />
          <span>Verifying session...</span>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}

export function AuthGuard(props: AuthGuardProps) {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center">
          <div className="text-muted-foreground flex items-center gap-2.5 text-sm">
            <Loader2 className="text-primary h-4 w-4 animate-spin" aria-hidden="true" />
            <span>Verifying session...</span>
          </div>
        </main>
      }
    >
      <AuthGuardInner {...props} />
    </Suspense>
  );
}
