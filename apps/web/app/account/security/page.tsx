'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type CustomerChangePasswordInput, customerChangePasswordSchema } from '@scenovix/shared';
import {
  AlertCircle,
  CheckCircle2,
  KeyRound,
  Loader2,
  LogOut,
  MailCheck,
  MonitorSmartphone,
  Trash2,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { PasswordInput } from '@/components/auth/password-input';
import { CustomerAccountShell } from '@/components/customer/customer-account-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import {
  useChangeCustomerPassword,
  useCustomerSessions,
  useRevokeCustomerSession,
} from '@/hooks/use-customer-experience';
import { customerResendVerificationRequest } from '@/lib/api/customer-auth.api';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';

export default function CustomerSecurityPage() {
  const router = useRouter();
  const { user, logoutAll } = useAuth();
  const { toast } = useToast();
  const sessionsQuery = useCustomerSessions();
  const revokeMutation = useRevokeCustomerSession();
  const changePasswordMutation = useChangeCustomerPassword();

  const [passwordMessage, setPasswordMessage] = useState<string | null>(null);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  const form = useForm<CustomerChangePasswordInput>({
    resolver: zodResolver(customerChangePasswordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmNewPassword: '',
    },
  });

  async function onChangePassword(values: CustomerChangePasswordInput) {
    setPasswordMessage(null);
    try {
      const result = await changePasswordMutation.mutateAsync(values);
      form.reset();
      const suffix =
        result.revokedOtherSessionsCount > 0
          ? ` ${result.revokedOtherSessionsCount} other active session(s) signed out.`
          : '';
      setPasswordMessage(`${result.message}${suffix}`);
      toast({
        variant: 'success',
        title: 'Password changed',
        description: `${result.message}${suffix}`,
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Password update failed',
        description:
          error instanceof ApiClientError ? error.message : 'Unable to update your password.',
      });
    }
  }

  async function handleResendVerification() {
    if (!user?.email) return;
    setResendingEmail(true);
    try {
      const res = await customerResendVerificationRequest(user.email);
      toast({
        variant: 'success',
        title: 'Verification requested',
        description: res.message ?? 'Verification instructions have been prepared.',
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not resend verification',
        description: error instanceof ApiClientError ? error.message : 'Please try again shortly.',
      });
    } finally {
      setResendingEmail(false);
    }
  }

  async function handleLogoutAll() {
    setLoggingOutAll(true);
    try {
      await logoutAll();
      router.replace('/login');
    } finally {
      setLoggingOutAll(false);
    }
  }

  const passwordError =
    changePasswordMutation.error instanceof ApiClientError
      ? changePasswordMutation.error.message
      : changePasswordMutation.error
        ? 'Could not update your password.'
        : null;

  return (
    <CustomerAccountShell
      title="Security & Sessions"
      description="Manage your account password, email verification status, and active login sessions."
    >
      {/* Email Verification Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MailCheck className="text-primary h-4 w-4" aria-hidden="true" />
            Email Verification
          </CardTitle>
          <CardDescription>
            Verified email addresses ensure reliable delivery of password resets and ticket
            confirmations.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1 text-sm">
            <p className="font-medium">{user?.email ?? 'No email registered'}</p>
            <p className="text-muted-foreground text-xs">
              {user?.emailVerifiedAt
                ? `Verified on ${new Date(user.emailVerifiedAt).toLocaleDateString()}`
                : 'Email verification is pending.'}
            </p>
          </div>
          {user?.emailVerifiedAt ? (
            <Badge variant="secondary" className="w-fit text-emerald-300">
              Verified
            </Badge>
          ) : user?.email ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={resendingEmail}
              onClick={() => void handleResendVerification()}
            >
              {resendingEmail ? 'Sending...' : 'Resend Verification'}
            </Button>
          ) : null}
        </CardContent>
      </Card>

      {/* Change Password */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="text-primary h-4 w-4" aria-hidden="true" />
            Change Password
          </CardTitle>
          <CardDescription>
            Updating your password automatically revokes other active sessions on your account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={form.handleSubmit((v) => void onChangePassword(v))}
            className="space-y-4"
            noValidate
          >
            {passwordMessage ? (
              <div
                role="status"
                className="flex items-start gap-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-200"
              >
                <CheckCircle2
                  className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                  aria-hidden="true"
                />
                <span>{passwordMessage}</span>
              </div>
            ) : null}

            {passwordError ? (
              <div
                role="alert"
                className="border-destructive/40 bg-destructive/10 text-destructive-foreground flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm"
              >
                <AlertCircle
                  className="text-destructive mt-0.5 h-4 w-4 shrink-0"
                  aria-hidden="true"
                />
                <span>{passwordError}</span>
              </div>
            ) : null}

            <div className="space-y-2">
              <Label htmlFor="currentPassword">Current Password</Label>
              <PasswordInput
                id="currentPassword"
                autoComplete="current-password"
                aria-invalid={Boolean(form.formState.errors.currentPassword)}
                {...form.register('currentPassword')}
              />
              {form.formState.errors.currentPassword ? (
                <p className="text-destructive text-xs">
                  {form.formState.errors.currentPassword.message}
                </p>
              ) : null}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="newPassword">New Password</Label>
                <PasswordInput
                  id="newPassword"
                  autoComplete="new-password"
                  aria-invalid={Boolean(form.formState.errors.newPassword)}
                  {...form.register('newPassword')}
                />
                {form.formState.errors.newPassword ? (
                  <p className="text-destructive text-xs">
                    {form.formState.errors.newPassword.message}
                  </p>
                ) : null}
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmNewPassword">Confirm New Password</Label>
                <PasswordInput
                  id="confirmNewPassword"
                  autoComplete="new-password"
                  aria-invalid={Boolean(form.formState.errors.confirmNewPassword)}
                  {...form.register('confirmNewPassword')}
                />
                {form.formState.errors.confirmNewPassword ? (
                  <p className="text-destructive text-xs">
                    {form.formState.errors.confirmNewPassword.message}
                  </p>
                ) : null}
              </div>
            </div>

            <Button type="submit" disabled={changePasswordMutation.isPending}>
              {changePasswordMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>
                {changePasswordMutation.isPending ? 'Updating password...' : 'Update Password'}
              </span>
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Active Sessions */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <MonitorSmartphone className="text-primary h-4 w-4" aria-hidden="true" />
              Active Sessions
            </CardTitle>
            <CardDescription>
              Sessions currently authorized for your customer account.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={loggingOutAll}
            onClick={() => void handleLogoutAll()}
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{loggingOutAll ? 'Revoking all...' : 'Sign Out All Devices'}</span>
          </Button>
        </CardHeader>
        <CardContent>
          {sessionsQuery.isLoading ? (
            <div className="space-y-2">
              {[1, 2].map((i) => (
                <div key={i} className="bg-muted/60 h-14 animate-pulse rounded-lg" />
              ))}
            </div>
          ) : sessionsQuery.isError ? (
            <div className="border-border/80 rounded-xl border border-dashed py-6 text-center text-sm">
              <p className="text-muted-foreground mb-2">Unable to load active sessions.</p>
              <Button
                type="button"
                size="xs"
                variant="outline"
                onClick={() => void sessionsQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : (sessionsQuery.data ?? []).length === 0 ? (
            <p className="text-muted-foreground text-sm">No active sessions returned.</p>
          ) : (
            <div className="space-y-2.5">
              {(sessionsQuery.data ?? []).map((sess) => (
                <div
                  key={sess.id}
                  className="border-border/80 flex flex-col gap-2 rounded-lg border px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-0.5 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="truncate font-medium">
                        {sess.deviceInfo ?? 'Web Browser Session'}
                      </span>
                      {sess.isCurrent ? <Badge variant="secondary">Current</Badge> : null}
                    </div>
                    <p className="text-muted-foreground">
                      IP: {sess.ipAddress ?? 'Unavailable'} · Last active:{' '}
                      {new Date(sess.lastActiveAt).toLocaleString()}
                    </p>
                  </div>

                  {!sess.isCurrent ? (
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      disabled={revokeMutation.isPending}
                      onClick={() => void revokeMutation.mutateAsync(sess.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Revoke
                    </Button>
                  ) : null}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </CustomerAccountShell>
  );
}
