'use client';

import { Eye, Loader2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

import { AdminShell } from '@/components/admin/admin-shell';
import { EmptyStateCard } from '@/components/admin/status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAdminRoles } from '@/hooks/use-admin';

export default function AdminRolesPage() {
  const rolesQuery = useAdminRoles();
  const roles = rolesQuery.data ?? [];

  return (
    <AdminShell
      title="Roles & Access Templates"
      subtitle="Inspect system and branch-scoped RBAC roles, assigned counts, and permission matrices."
      actions={
        <Button size="sm" variant="outline" asChild>
          <Link href="/admin/permissions">Permission Catalog</Link>
        </Button>
      }
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Platform Roles</CardTitle>
          <CardDescription>
            SUPER_ADMIN is system-protected; branch operational roles can have permissions
            customized within the actor’s permission ceiling.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {rolesQuery.isLoading ? (
            <div className="text-muted-foreground flex items-center justify-center gap-2 py-16 text-sm">
              <Loader2 className="text-primary h-5 w-5 animate-spin" />
              <span>Loading roles...</span>
            </div>
          ) : roles.length === 0 ? (
            <EmptyStateCard
              icon={<ShieldCheck className="h-8 w-8" />}
              title="No roles configured"
              description="Database role seeds have not been initialized yet."
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Role</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead>System</TableHead>
                  <TableHead className="text-right">Assigned Users</TableHead>
                  <TableHead className="text-right">Permissions</TableHead>
                  <TableHead className="text-right">Manage</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {roles.map((role) => (
                  <TableRow key={role.id}>
                    <TableCell>
                      <Link
                        href={`/admin/roles/${role.id}`}
                        className="hover:text-primary font-medium transition-colors"
                      >
                        {role.name}
                      </Link>
                      <p className="text-muted-foreground font-mono text-xs">{role.code}</p>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {role.isBranchScoped ? 'Branch Scoped' : 'Global'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge variant={role.isSystem ? 'secondary' : 'outline'}>
                        {role.isSystem ? 'System' : 'Custom'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono">{role.assignedCount}</TableCell>
                    <TableCell className="text-right font-mono">{role.permissionCount}</TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="xs" asChild>
                        <Link href={`/admin/roles/${role.id}`}>
                          <Eye className="h-3.5 w-3.5" />
                          Configure
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </AdminShell>
  );
}
