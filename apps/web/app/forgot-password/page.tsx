'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type ForgotPasswordInput, forgotPasswordSchema } from '@scenovix/shared';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import { AuthShell } from '@/components/auth/auth-shell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiRequest } from '@/lib/api-client';

export default function ForgotPasswordPage() {
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);

  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    },
  });

  const forgotMutation = useMutation({
    mutationFn: async (values: ForgotPasswordInput) => {
      return apiRequest<{ message: string }>('/auth/forgot-password', {
        method: 'POST',
        body: values,
      });
    },
    onSuccess: (data) => {
      setSubmittedMessage(
        data.message ??
          'If an account with that email address exists, password reset instructions have been prepared.',
      );
    },
  });

  const errorMessage =
    forgotMutation.error instanceof ApiClientError
      ? forgotMutation.error.message
      : forgotMutation.error
        ? 'Unable to process your request right now.'
        : null;

  return (
    <AuthShell
      portalLabel="Recovery"
      title="Forgot password"
      description="Enter your account email to request a password reset token."
    >
      {submittedMessage ? (
        <div className="space-y-4">
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-3 text-sm text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <span>{submittedMessage}</span>
          </div>
          <Button asChild variant="outline" className="w-full">
            <Link href="/login">Back to sign in</Link>
          </Button>
        </div>
      ) : (
        <form
          onSubmit={form.handleSubmit((values) => forgotMutation.mutate(values))}
          className="space-y-4"
          noValidate
        >
          {errorMessage && (
            <div
              role="alert"
              className="border-destructive/40 bg-destructive/10 text-destructive-foreground flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm"
            >
              <AlertCircle
                className="text-destructive mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span>{errorMessage}</span>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="email">Email address</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
              aria-invalid={Boolean(form.formState.errors.email)}
              {...form.register('email')}
            />
            {form.formState.errors.email && (
              <p className="text-destructive text-xs">{form.formState.errors.email.message}</p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={forgotMutation.isPending}>
            {forgotMutation.isPending && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>{forgotMutation.isPending ? 'Sending...' : 'Request reset link'}</span>
          </Button>

          <p className="text-muted-foreground pt-2 text-center text-sm">
            Remembered your password?{' '}
            <Link
              href="/login"
              className="text-primary font-medium underline-offset-4 hover:underline"
            >
              Sign in
            </Link>
          </p>
        </form>
      )}
    </AuthShell>
  );
}
