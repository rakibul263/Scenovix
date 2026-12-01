'use client';

import { type AdminPermissionDto, RoleCode } from '@scenovix/shared';
import { ArrowLeft, Loader2, Lock, Save } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMemo, useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { EmptyStateCard } from '@/components/admin/status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/components/ui/toast';
import { useAdminPermissions, useAdminRole, useUpdateRolePermissions } from '@/hooks/use-admin';
import { ApiClientError } from '@/lib/api-client';

export default function AdminRoleDetailPage() {
  const params = useParams<{ roleId: string }>();
  const roleId = params?.roleId ?? '';
  const { toast } = useToast();

  const roleQuery = useAdminRole(roleId);
  const permissionsQuery = useAdminPermissions();
  const updatePermissionsMutation = useUpdateRolePermissions(roleId);

  const [draftSelectedIds, setDraftSelectedIds] = useState<string[] | null>(null);
  const role = roleQuery.data;
  const selectedIds = useMemo(
    () => draftSelectedIds ?? role?.permissions.map((p) => p.id) ?? [],
    [draftSelectedIds, role],
  );

  const groupedPermissions = useMemo(() => {
    const groups = new Map<string, AdminPermissionDto[]>();
    for (const perm of permissionsQuery.data ?? []) {
      const list = groups.get(perm.resource) ?? [];
      list.push(perm);
      groups.set(perm.resource, list);
    }
    return Array.from(groups.entries());
  }, [permissionsQuery.data]);

  const isProtectedSuperAdmin = role?.code === RoleCode.SuperAdmin;

  const togglePermission = (permissionId: string) => {
    if (isProtectedSuperAdmin) {
      return;
    }
    const base = draftSelectedIds ?? role?.permissions.map((p) => p.id) ?? [];
    setDraftSelectedIds(
      base.includes(permissionId)
        ? base.filter((id) => id !== permissionId)
        : [...base, permissionId],
    );
  };

  const handleSave = async () => {
    try {
      await updatePermissionsMutation.mutateAsync({ permissionIds: selectedIds });
      toast({
        title: 'Role permissions updated',
        description: `Updated ${selectedIds.length} permissions for ${role?.name}.`,
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Failed to update permissions',
        description:
          error instanceof ApiClientError ? error.message : 'Unable to save permissions.',
        variant: 'error',
      });
    }
  };

  return (
    <AdminShell
      title={role ? `${role.name} (${role.code})` : 'Role Matrix'}
      subtitle={role?.description ?? 'Inspect and configure resource permissions'}
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link href="/admin/roles">
              <ArrowLeft className="h-4 w-4" />
              All Roles
            </Link>
          </Button>
          {role && !isProtectedSuperAdmin ? (
            <Button
              size="sm"
              disabled={updatePermissionsMutation.isPending || selectedIds.length === 0}
              onClick={() => void handleSave()}
            >
              <Save className="h-4 w-4" />
              {updatePermissionsMutation.isPending ? 'Saving...' : 'Save Permissions'}
            </Button>
          ) : null}
        </div>
      }
    >
      {roleQuery.isLoading || permissionsQuery.isLoading ? (
        <div className="text-muted-foreground flex items-center justify-center gap-2 py-20 text-sm">
          <Loader2 className="text-primary h-5 w-5 animate-spin" />
          <span>Loading role permission matrix...</span>
        </div>
      ) : roleQuery.isError || !role ? (
        <EmptyStateCard
          title="Role not found"
          description={roleQuery.error?.message || 'Unable to load the requested role.'}
        />
      ) : (
        <div className="space-y-6">
          {isProtectedSuperAdmin ? (
            <div className="flex items-center gap-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
              <Lock className="h-4 w-4 shrink-0" />
              <span>
                The SUPER_ADMIN role holds immutable platform-wide governance permissions and cannot
                be stripped.
              </span>
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            {groupedPermissions.map(([resource, perms]) => (
              <Card key={resource}>
                <CardHeader className="pb-3">
                  <div className="flex items-center justify-between">
                    <CardTitle className="font-mono text-sm uppercase">{resource}</CardTitle>
                    <Badge variant="outline">
                      {perms.filter((p) => selectedIds.includes(p.id)).length} / {perms.length}
                    </Badge>
                  </div>
                  <CardDescription>Fine-grained actions for {resource}</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {perms.map((perm) => {
                    const checked = selectedIds.includes(perm.id);
                    return (
                      <label
                        key={perm.id}
                        className="border-border/60 hover:bg-muted/40 flex cursor-pointer items-start gap-3 rounded-lg border p-2.5 transition-colors"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={isProtectedSuperAdmin}
                          onChange={() => togglePermission(perm.id)}
                          className="accent-primary mt-1 h-4 w-4 rounded"
                        />
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-semibold">{perm.code}</p>
                          <p className="text-muted-foreground text-xs">
                            {perm.description || `${perm.resource}.${perm.action}`}
                          </p>
                        </div>
                      </label>
                    );
                  })}
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      )}
    </AdminShell>
  );
}
