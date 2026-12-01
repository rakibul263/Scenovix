'use client';

import { AuthPortal, type AuthSessionDto } from '@scenovix/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Loader2, LogOut, Save, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { AdminShell } from '@/components/admin/admin-shell';
import { formatDateTime, RoleBadge } from '@/components/admin/status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useUpdateAdminProfile } from '@/hooks/use-admin';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';

export default function AdminProfilePage() {
  const { user, accessToken, logout, logoutAll } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const updateProfileMutation = useUpdateAdminProfile();

  const [draft, setDraft] = useState<{
    firstName: string;
    lastName: string;
    displayName: string;
    phone: string;
    preferredLanguage: string;
  } | null>(null);

  const baseProfile = {
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    displayName: user?.displayName ?? `${user?.firstName ?? ''} ${user?.lastName ?? ''}`.trim(),
    phone: user?.phone ?? '',
    preferredLanguage: 'en',
  };

  const formProfile = draft ?? baseProfile;
  const firstName = formProfile.firstName;
  const lastName = formProfile.lastName;
  const displayName = formProfile.displayName;
  const phone = formProfile.phone;
  const preferredLanguage = formProfile.preferredLanguage;

  const setFirstName = (val: string) =>
    setDraft((prev) => ({ ...(prev ?? baseProfile), firstName: val }));
  const setLastName = (val: string) =>
    setDraft((prev) => ({ ...(prev ?? baseProfile), lastName: val }));
  const setDisplayName = (val: string) =>
    setDraft((prev) => ({ ...(prev ?? baseProfile), displayName: val }));
  const setPhone = (val: string) => setDraft((prev) => ({ ...(prev ?? baseProfile), phone: val }));
  const setPreferredLanguage = (val: string) =>
    setDraft((prev) => ({ ...(prev ?? baseProfile), preferredLanguage: val }));

  const sessionsQuery = useQuery({
    queryKey: ['admin', 'sessions'],
    enabled: Boolean(accessToken),
    queryFn: () =>
      apiRequest<AuthSessionDto[]>('/auth/sessions', {
        accessToken,
      }),
  });

  const revokeSessionMutation = useMutation({
    mutationFn: (sessionId: string) =>
      apiRequest('/auth/sessions/' + sessionId, {
        method: 'DELETE',
        accessToken,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['admin', 'sessions'] });
      toast({
        title: 'Session revoked',
        description: 'Selected administrative session has been terminated.',
        variant: 'success',
      });
    },
  });

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateProfileMutation.mutateAsync({
        firstName,
        lastName,
        displayName,
        phone,
        preferredLanguage,
      });
      toast({
        title: 'Profile updated',
        description: 'Administrative profile preferences saved.',
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Profile update failed',
        description: error instanceof ApiClientError ? error.message : 'Unable to save profile.',
        variant: 'error',
      });
    }
  };

  return (
    <AdminShell
      title="Admin Profile & Sessions"
      subtitle="Manage your Super Admin identity, active refresh sessions, and sign-out controls."
    >
      <div className="space-y-6">
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-base">Personal Identity</CardTitle>
              <CardDescription>
                Changes update your Super Admin profile and emit an audit log entry.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => void handleProfileSave(e)}
                className="grid gap-4 sm:grid-cols-2"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="prof-first">First Name</Label>
                  <Input
                    id="prof-first"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prof-last">Last Name</Label>
                  <Input
                    id="prof-last"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prof-display">Display Name</Label>
                  <Input
                    id="prof-display"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prof-phone">Phone</Label>
                  <Input id="prof-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prof-email">Email (Read-only)</Label>
                  <Input id="prof-email" value={user?.email ?? ''} disabled />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="prof-lang">Preferred Language</Label>
                  <Input
                    id="prof-lang"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value)}
                  />
                </div>
                <div className="flex justify-end sm:col-span-2">
                  <Button type="submit" disabled={updateProfileMutation.isPending}>
                    <Save className="h-4 w-4" />
                    {updateProfileMutation.isPending ? 'Saving...' : 'Save Profile'}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <KeyRound className="h-4 w-4" />
                Roles &amp; Security Actions
              </CardTitle>
              <CardDescription>Verified backend permissions for this session.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-1.5">
                {(user?.roles ?? []).map((role) => (
                  <RoleBadge key={role} role={role} />
                ))}
              </div>
              <p className="text-muted-foreground text-xs">
                {user?.permissions.length ?? 0} active system permissions loaded.
              </p>
              <div className="space-y-2 border-t pt-4">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => void logout(AuthPortal.Admin)}
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out Current Session
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  className="w-full"
                  onClick={() => void logoutAll()}
                >
                  Revoke All Active Sessions
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Active Sessions</CardTitle>
            <CardDescription>Sessions currently authorized across devices.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {sessionsQuery.isLoading ? (
              <div className="text-muted-foreground flex items-center gap-2 py-6 text-sm">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Loading active sessions...</span>
              </div>
            ) : (sessionsQuery.data ?? []).length === 0 ? (
              <p className="text-muted-foreground text-xs">No active sessions returned.</p>
            ) : (
              (sessionsQuery.data ?? []).map((session) => (
                <div
                  key={session.id}
                  className="border-border/70 flex flex-col justify-between gap-3 rounded-lg border p-3 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="outline">{session.portal}</Badge>
                      {session.isCurrent ? (
                        <Badge className="bg-emerald-500/20 text-emerald-300">Current</Badge>
                      ) : null}
                      <span className="font-mono text-xs">{session.ipAddress || 'Local'}</span>
                    </div>
                    <p className="text-muted-foreground mt-1 text-xs">
                      {session.deviceInfo || 'Browser / Client'} · Last active{' '}
                      {formatDateTime(session.lastActiveAt)}
                    </p>
                  </div>
                  {!session.isCurrent ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={revokeSessionMutation.isPending}
                      onClick={() => void revokeSessionMutation.mutateAsync(session.id)}
                    >
                      <Trash2 className="text-destructive h-3.5 w-3.5" />
                      Revoke
                    </Button>
                  ) : null}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </AdminShell>
  );
}
