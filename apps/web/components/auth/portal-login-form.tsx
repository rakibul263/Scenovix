'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  type AuthPortal,
  type AuthTokenResponse,
  type LoginInput,
  loginSchema,
  RoleCode,
} from '@scenovix/shared';
import { useMutation } from '@tanstack/react-query';
import { AlertCircle, KeyRound, Loader2, LogIn } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { useForm } from 'react-hook-form';

import { AuthShell } from '@/components/auth/auth-shell';
import { PasswordInput } from '@/components/auth/password-input';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiRequest } from '@/lib/api-client';
import { sanitizeInternalRedirectPath } from '@/lib/navigation-security';
import { getDefaultRouteForUser, useAuth } from '@/providers/auth-provider';

interface DevQuickAccount {
  label: string;
  identifier: string;
  password: string;
}

interface PortalLoginFormProps {
  portal: AuthPortal;
  portalLabel: string;
  title: string;
  description: string;
  endpointPath: string;
  identifierLabel?: string;
  identifierPlaceholder?: string;
  showCustomerLinks?: boolean;
  devQuickAccounts?: DevQuickAccount[];
}

function PortalLoginFormInner({
  portal,
  portalLabel,
  title,
  description,
  endpointPath,
  identifierLabel = 'Email or phone',
  identifierPlaceholder = 'name@example.com',
  showCustomerLinks = false,
  devQuickAccounts,
}: PortalLoginFormProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isAuthenticated, isRestoring, setSession, user } = useAuth();

  const rawNext = searchParams.get('next');
  const [activeQuickIdentifier, setActiveQuickIdentifier] = useState<string | null>(null);

  const clientHostname = useSyncExternalStore(
    () => () => {},
    () => window.location.hostname,
    () => '',
  );
  const isLocalHost =
    clientHostname === 'localhost' ||
    clientHostname === '127.0.0.1' ||
    clientHostname.startsWith('192.168.');

  const showQuickAccounts =
    Boolean(devQuickAccounts?.length) &&
    (process.env.NODE_ENV === 'development' ||
      process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN === 'true' ||
      isLocalHost);

  useEffect(() => {
    if (!isRestoring && isAuthenticated && user) {
      const defaultRoute = getDefaultRouteForUser(user);
      const target =
        showCustomerLinks && user.roles.includes(RoleCode.Customer) && rawNext
          ? sanitizeInternalRedirectPath(rawNext, defaultRoute)
          : defaultRoute;
      router.replace(target);
    }
  }, [isAuthenticated, isRestoring, rawNext, router, showCustomerLinks, user]);

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: '',
      password: '',
    },
  });

  const loginMutation = useMutation({
    mutationFn: async (values: LoginInput) => {
      return apiRequest<AuthTokenResponse>(endpointPath, {
        method: 'POST',
        body: values,
      });
    },
    onSuccess: (data) => {
      setSession(data);
      const defaultRoute = getDefaultRouteForUser(data.user);
      const target =
        showCustomerLinks && data.user.roles.includes(RoleCode.Customer) && rawNext
          ? sanitizeInternalRedirectPath(rawNext, defaultRoute)
          : defaultRoute;
      router.replace(target);
    },
  });

  const errorMessage =
    loginMutation.error instanceof ApiClientError
      ? loginMutation.error.message
      : loginMutation.error
        ? 'Unable to sign in. Please check your credentials and try again.'
        : null;

  const safeNextForRegister = rawNext ? sanitizeInternalRedirectPath(rawNext, '') : '';
  const registerHref = safeNextForRegister
    ? `/register?next=${encodeURIComponent(safeNextForRegister)}`
    : '/register';

  return (
    <AuthShell portalLabel={portalLabel} title={title} description={description}>
      <form
        onSubmit={form.handleSubmit((values) => loginMutation.mutate(values))}
        className="space-y-4"
        noValidate
        data-portal={portal}
      >
        {safeNextForRegister && showCustomerLinks ? (
          <div className="border-primary/30 bg-primary/10 text-foreground rounded-lg border px-3.5 py-2.5 text-xs">
            Sign in with your customer account to continue where you left off.
          </div>
        ) : null}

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
          <Label htmlFor="identifier">{identifierLabel}</Label>
          <Input
            id="identifier"
            type="text"
            autoComplete="username"
            placeholder={identifierPlaceholder}
            aria-invalid={Boolean(form.formState.errors.identifier)}
            {...form.register('identifier')}
          />
          {form.formState.errors.identifier && (
            <p className="text-destructive text-xs">{form.formState.errors.identifier.message}</p>
          )}
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            {showCustomerLinks && (
              <Link
                href="/forgot-password"
                className="text-muted-foreground hover:text-foreground text-xs underline-offset-4 hover:underline"
              >
                Forgot password?
              </Link>
            )}
          </div>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            aria-invalid={Boolean(form.formState.errors.password)}
            {...form.register('password')}
          />
          {form.formState.errors.password && (
            <p className="text-destructive text-xs">{form.formState.errors.password.message}</p>
          )}
        </div>

        <Button type="submit" className="w-full" disabled={loginMutation.isPending}>
          {loginMutation.isPending && (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
          )}
          <span>{loginMutation.isPending ? 'Signing in...' : 'Sign in'}</span>
        </Button>

        {showCustomerLinks && (
          <p className="text-muted-foreground pt-2 text-center text-sm">
            New to Scenovix?{' '}
            <Link
              href={registerHref}
              className="text-primary font-medium underline-offset-4 hover:underline"
            >
              Create an account
            </Link>
          </p>
        )}

        {showQuickAccounts && devQuickAccounts ? (
          <div className="border-border/80 bg-muted/35 mt-5 space-y-3 rounded-xl border p-4 text-xs shadow-inner">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <KeyRound className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                <p className="text-foreground font-semibold">Quick Demo Login (1-Click)</p>
              </div>
              <span className="border-border/70 bg-background/80 text-muted-foreground rounded px-1.5 py-0.5 font-mono text-[10px]">
                Default Pass Ready
              </span>
            </div>
            <div className="space-y-2">
              {devQuickAccounts.map((acc) => {
                const isThisLoggingIn =
                  loginMutation.isPending && activeQuickIdentifier === acc.identifier;
                return (
                  <div
                    key={acc.identifier}
                    className="border-border/70 bg-background/85 hover:border-primary/40 flex items-center justify-between gap-2.5 rounded-lg border px-3 py-2 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-foreground truncate font-semibold">{acc.label}</p>
                      <p className="text-muted-foreground truncate font-mono text-[11px]">
                        {acc.identifier} ·{' '}
                        <span className="text-foreground/80">{acc.password}</span>
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        size="xs"
                        variant="outline"
                        disabled={loginMutation.isPending}
                        onClick={() => {
                          form.setValue('identifier', acc.identifier, { shouldValidate: true });
                          form.setValue('password', acc.password, { shouldValidate: true });
                        }}
                      >
                        Fill
                      </Button>
                      <Button
                        type="button"
                        size="xs"
                        className="gap-1"
                        disabled={loginMutation.isPending}
                        onClick={() => {
                          setActiveQuickIdentifier(acc.identifier);
                          form.setValue('identifier', acc.identifier, { shouldValidate: true });
                          form.setValue('password', acc.password, { shouldValidate: true });
                          loginMutation.mutate({
                            identifier: acc.identifier,
                            password: acc.password,
                          });
                        }}
                      >
                        {isThisLoggingIn ? (
                          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                        ) : (
                          <LogIn className="h-3 w-3" aria-hidden="true" />
                        )}
                        <span>{isThisLoggingIn ? 'Signing in...' : 'Login'}</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : null}
      </form>
    </AuthShell>
  );
}

export function PortalLoginForm(props: PortalLoginFormProps) {
  return (
    <Suspense fallback={null}>
      <PortalLoginFormInner {...props} />
    </Suspense>
  );
}
