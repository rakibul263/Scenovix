'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { type CustomerRegisterInput, customerRegisterSchema } from '@scenovix/shared';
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
import { sanitizeInternalRedirectPath } from '@/lib/navigation-security';

function CustomerRegisterContent() {
  const searchParams = useSearchParams();
  const safeNext = sanitizeInternalRedirectPath(searchParams.get('next'), '');
  const loginHref = safeNext ? `/login?next=${encodeURIComponent(safeNext)}` : '/login';
  const [registeredEmail, setRegisteredEmail] = useState<string | null>(null);

  const form = useForm<CustomerRegisterInput>({
    resolver: zodResolver(customerRegisterSchema),
    defaultValues: {
      fullName: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
    },
  });

  const registerMutation = useMutation({
    mutationFn: async (values: CustomerRegisterInput) => {
      return apiRequest('/auth/customer/register', {
        method: 'POST',
        body: {
          fullName: values.fullName,
          email: values.email,
          phone: values.phone ? values.phone : undefined,
          password: values.password,
          confirmPassword: values.confirmPassword,
        },
      });
    },
    onSuccess: (_data, variables) => {
      setRegisteredEmail(variables.email);
      form.reset();
    },
  });

  const errorMessage =
    registerMutation.error instanceof ApiClientError
      ? registerMutation.error.message
      : registerMutation.error
        ? 'Unable to complete registration. Please review your details.'
        : null;

  return (
    <AuthShell
      portalLabel="Customer"
      title="Create your account"
      description="Register to reserve seats and manage your cinema bookings."
    >
      {registeredEmail ? (
        <div className="space-y-4">
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-3 text-sm text-emerald-200"
          >
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" aria-hidden="true" />
            <div>
              <p className="font-medium">Account created</p>
              <p className="mt-0.5 text-xs text-emerald-200/80">
                Registered {registeredEmail}. You can now sign in with your credentials.
              </p>
            </div>
          </div>
          <Button asChild className="w-full">
            <Link href={loginHref}>Continue to sign in</Link>
          </Button>
        </div>
      ) : (
        <form
          onSubmit={form.handleSubmit((values) => registerMutation.mutate(values))}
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
            <Label htmlFor="fullName">Full name</Label>
            <Input
              id="fullName"
              type="text"
              autoComplete="name"
              placeholder="Jane Doe"
              aria-invalid={Boolean(form.formState.errors.fullName)}
              {...form.register('fullName')}
            />
            {form.formState.errors.fullName && (
              <p className="text-destructive text-xs">{form.formState.errors.fullName.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">Email address</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="jane@example.com"
              aria-invalid={Boolean(form.formState.errors.email)}
              {...form.register('email')}
            />
            {form.formState.errors.email && (
              <p className="text-destructive text-xs">{form.formState.errors.email.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="phone">Phone number (optional)</Label>
            <Input
              id="phone"
              type="tel"
              autoComplete="tel"
              placeholder="+15551234567"
              aria-invalid={Boolean(form.formState.errors.phone)}
              {...form.register('phone')}
            />
            {form.formState.errors.phone && (
              <p className="text-destructive text-xs">{form.formState.errors.phone.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <PasswordInput
              id="password"
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              aria-invalid={Boolean(form.formState.errors.password)}
              {...form.register('password')}
            />
            <p className="text-muted-foreground text-xs">
              Use at least 8 characters with uppercase, lowercase, number, and symbol.
            </p>
            {form.formState.errors.password && (
              <p className="text-destructive text-xs">{form.formState.errors.password.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirmPassword">Confirm password</Label>
            <PasswordInput
              id="confirmPassword"
              autoComplete="new-password"
              placeholder="Re-enter your password"
              aria-invalid={Boolean(form.formState.errors.confirmPassword)}
              {...form.register('confirmPassword')}
            />
            {form.formState.errors.confirmPassword && (
              <p className="text-destructive text-xs">
                {form.formState.errors.confirmPassword.message}
              </p>
            )}
          </div>

          <Button type="submit" className="w-full" disabled={registerMutation.isPending}>
            {registerMutation.isPending && (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            <span>{registerMutation.isPending ? 'Creating account...' : 'Create account'}</span>
          </Button>

          <p className="text-muted-foreground pt-2 text-center text-sm">
            Already have an account?{' '}
            <Link
              href={loginHref}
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

export default function CustomerRegisterPage() {
  return (
    <Suspense fallback={null}>
      <CustomerRegisterContent />
    </Suspense>
  );
}
