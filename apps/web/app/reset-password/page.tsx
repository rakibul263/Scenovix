'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type ResetPasswordInput, resetPasswordSchema } from '@scenovix/shared';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';

import { AuthShell } from '@/components/auth/auth-shell';
import { PasswordInput } from '@/components/auth/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiRequest } from '@/lib/api-client';

function ResetPasswordFormContent() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const form = useForm<ResetPasswordInput>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      token: initialToken,
      password: '',
      confirmPassword: '',
    },
  });

  const resetMutation = useMutation({
    mutationFn: async (values: ResetPasswordInput) => {
      return apiRequest<{ message: string }>('/auth/reset-password', {
        method: 'POST',
        body: values,
      });
    },
    onSuccess: (data) => {
      setSuccessMessage(
        data.message ?? 'Password reset successfully. You can now sign in with your new password.',
      );
      form.reset();
    },
  });

  const errorMessage =
    resetMutation.error instanceof ApiClientError
      ? resetMutation.error.message
      : resetMutation.error
        ? 'Unable to reset password. Your token may be invalid or expired.'
        : null;

  if (successMessage) {
    return (
      <div className="space-y-4">
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-3 text-sm text-emerald-200"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
        <Button asChild className="w-full">
          <Link href="/login">Continue to sign in</Link>
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={form.handleSubmit((values) => resetMutation.mutate(values))}
      className="space-y-4"
      noValidate
    >
      {errorMessage && (
        <div
          role="alert"
          className="border-destructive/40 bg-destructive/10 text-destructive-foreground flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm"
        >
          <AlertCircle className="text-destructive mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="space-y-2">
        <Label htmlFor="token">Reset token</Label>
        <Input
          id="token"
          type="text"
          placeholder="Paste your reset token"
          aria-invalid={Boolean(form.formState.errors.token)}
          {...form.register('token')}
        />
        {form.formState.errors.token && (
          <p className="text-destructive text-xs">{form.formState.errors.token.message}</p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="password">New password</Label>
        <PasswordInput
          id="password"
          autoComplete="new-password"
          placeholder="Minimum 8 characters"
          aria-invalid={Boolean(form.formState.errors.password)}
          {...form.register('password')}
        />
        {form.formState.errors.password && (
          <p className="text-destructive text-xs">{form.formState.errors.password.message}</p>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirmPassword">Confirm new password</Label>
        <PasswordInput
          id="confirmPassword"
          autoComplete="new-password"
          placeholder="Re-enter your new password"
          aria-invalid={Boolean(form.formState.errors.confirmPassword)}
          {...form.register('confirmPassword')}
        />
        {form.formState.errors.confirmPassword && (
          <p className="text-destructive text-xs">
            {form.formState.errors.confirmPassword.message}
          </p>
        )}
      </div>

      <Button type="submit" className="w-full" disabled={resetMutation.isPending}>
        {resetMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        <span>{resetMutation.isPending ? 'Resetting...' : 'Reset password'}</span>
      </Button>
    </form>
  );
}

export default function ResetPasswordPage() {
  return (
    <AuthShell
      portalLabel="Recovery"
      title="Reset password"
      description="Enter your reset token and choose a strong new password."
    >
      <Suspense fallback={<p className="text-muted-foreground text-sm">Loading reset form...</p>}>
        <ResetPasswordFormContent />
      </Suspense>
    </AuthShell>
  );
}
