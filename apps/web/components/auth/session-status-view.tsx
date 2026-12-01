'use client';

import { type AuthPortal } from '@scenovix/shared';
import { LogOut, ShieldCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { AuthShell } from '@/components/auth/auth-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getLoginRouteForPortal, useAuth } from '@/providers/auth-provider';

interface SessionStatusViewProps {
  portal: AuthPortal;
  portalLabel: string;
  title: string;
}

export function SessionStatusView({ portal, portalLabel, title }: SessionStatusViewProps) {
  const router = useRouter();
  const { user, logout, logoutAll } = useAuth();
  const [busy, setBusy] = useState(false);

  if (!user) {
    return null;
  }

  async function handleLogout(allSessions: boolean) {
    setBusy(true);
    try {
      if (allSessions) {
        await logoutAll();
      } else {
        await logout(portal);
      }
      router.replace(getLoginRouteForPortal(portal));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      portalLabel={portalLabel}
      title={title}
      description="Authenticated session verified by backend RBAC."
    >
      <div className="space-y-4">
        <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-3 text-sm text-emerald-200">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <div className="space-y-1">
            <p className="font-medium">{user.displayName ?? user.email}</p>
            <p className="text-xs text-emerald-200/80">{user.email ?? user.phone}</p>
          </div>
        </div>

        <div className="space-y-2 text-xs">
          <p className="text-muted-foreground font-medium uppercase">Roles</p>
          <div className="flex flex-wrap gap-1.5">
            {user.roles.map((role) => (
              <Badge key={role} variant="secondary">
                {role}
              </Badge>
            ))}
          </div>
        </div>

        {user.assignedBranches.length > 0 && (
          <div className="space-y-2 text-xs">
            <p className="text-muted-foreground font-medium uppercase">Assigned Branches</p>
            <div className="flex flex-wrap gap-1.5">
              {user.assignedBranches.map((branch) => (
                <Badge key={branch.branchId} variant="outline">
                  {branch.branchCode} · {branch.branchName}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <div className="flex flex-col gap-2 pt-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={busy}
            onClick={() => void handleLogout(false)}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign out</span>
          </Button>
          <Button
            type="button"
            variant="destructive"
            className="flex-1"
            disabled={busy}
            onClick={() => void handleLogout(true)}
          >
            <span>Sign out all devices</span>
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}
