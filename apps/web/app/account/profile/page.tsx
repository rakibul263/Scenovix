'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  AuthPortal,
  type CustomerProfileUpdateInput,
  customerProfileUpdateSchema,
} from '@scenovix/shared';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';

import { CustomerAccountShell } from '@/components/customer/customer-account-shell';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useToast } from '@/components/ui/toast';
import { useCustomerProfile, useUpdateCustomerProfile } from '@/hooks/use-customer-experience';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';

export default function CustomerProfilePage() {
  const { refreshSession } = useAuth();
  const { toast } = useToast();
  const profileQuery = useCustomerProfile();
  const updateMutation = useUpdateCustomerProfile();
  const [savedBanner, setSavedBanner] = useState<string | null>(null);

  const form = useForm<CustomerProfileUpdateInput>({
    resolver: zodResolver(customerProfileUpdateSchema),
    defaultValues: {
      firstName: '',
      lastName: '',
      displayName: '',
      phone: '',
      preferredLanguage: 'en',
    },
  });

  useEffect(() => {
    if (profileQuery.data) {
      form.reset({
        firstName: profileQuery.data.firstName,
        lastName: profileQuery.data.lastName,
        displayName: profileQuery.data.displayName ?? '',
        phone: profileQuery.data.phone ?? '',
        preferredLanguage: profileQuery.data.preferredLanguage ?? 'en',
      });
    }
  }, [form, profileQuery.data]);

  async function onSubmit(values: CustomerProfileUpdateInput) {
    setSavedBanner(null);
    try {
      await updateMutation.mutateAsync(values);
      await refreshSession(AuthPortal.Customer);
      setSavedBanner('Your profile details have been updated.');
      toast({
        variant: 'success',
        title: 'Profile updated',
        description: 'Your personal details have been saved.',
      });
    } catch (error) {
      toast({
        variant: 'error',
        title: 'Could not save profile',
        description:
          error instanceof ApiClientError ? error.message : 'Please review your details and retry.',
      });
    }
  }

  const errorMessage =
    updateMutation.error instanceof ApiClientError
      ? updateMutation.error.message
      : updateMutation.error
        ? 'Unable to save profile updates right now.'
        : null;

  return (
    <CustomerAccountShell
      title="Profile Settings"
      description="Update your display name, contact number, and language preference."
    >
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Personal Information</CardTitle>
          <CardDescription>
            Email address changes require verification through support. Name and phone details
            update immediately.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {profileQuery.isLoading ? (
            <div className="space-y-4 py-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-muted/60 h-11 animate-pulse rounded-lg" />
              ))}
            </div>
          ) : profileQuery.isError ? (
            <div className="border-border/80 rounded-xl border border-dashed py-8 text-center text-sm">
              <p className="text-muted-foreground mb-3">
                Unable to load your profile information right now.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => void profileQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          ) : (
            <form
              onSubmit={form.handleSubmit((v) => void onSubmit(v))}
              className="space-y-4"
              noValidate
            >
              {savedBanner ? (
                <div
                  role="status"
                  className="flex items-start gap-2.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-200"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400"
                    aria-hidden="true"
                  />
                  <span>{savedBanner}</span>
                </div>
              ) : null}

              {errorMessage ? (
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
              ) : null}

              <div className="space-y-2">
                <Label htmlFor="account-email">Email Address</Label>
                <Input
                  id="account-email"
                  type="email"
                  value={profileQuery.data?.email ?? ''}
                  disabled
                  readOnly
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="firstName">First Name</Label>
                  <Input
                    id="firstName"
                    type="text"
                    aria-invalid={Boolean(form.formState.errors.firstName)}
                    {...form.register('firstName')}
                  />
                  {form.formState.errors.firstName ? (
                    <p className="text-destructive text-xs">
                      {form.formState.errors.firstName.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="lastName">Last Name</Label>
                  <Input
                    id="lastName"
                    type="text"
                    aria-invalid={Boolean(form.formState.errors.lastName)}
                    {...form.register('lastName')}
                  />
                  {form.formState.errors.lastName ? (
                    <p className="text-destructive text-xs">
                      {form.formState.errors.lastName.message}
                    </p>
                  ) : null}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="displayName">Display Name</Label>
                <Input
                  id="displayName"
                  type="text"
                  placeholder="How your name appears in your account"
                  {...form.register('displayName')}
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number (E.164, optional)</Label>
                  <Input
                    id="phone"
                    type="tel"
                    placeholder="+15551234567"
                    aria-invalid={Boolean(form.formState.errors.phone)}
                    {...form.register('phone')}
                  />
                  {form.formState.errors.phone ? (
                    <p className="text-destructive text-xs">
                      {form.formState.errors.phone.message}
                    </p>
                  ) : null}
                </div>

                <div className="space-y-2">
                  <Label htmlFor="preferredLanguage">Preferred Language</Label>
                  <select
                    id="preferredLanguage"
                    {...form.register('preferredLanguage')}
                    className="border-input bg-background h-9 w-full rounded-md border px-3 text-sm"
                  >
                    <option value="en">English (EN)</option>
                    <option value="bn">Bengali (BN)</option>
                    <option value="es">Spanish (ES)</option>
                    <option value="fr">French (FR)</option>
                  </select>
                </div>
              </div>

              <div className="pt-2">
                <Button type="submit" disabled={updateMutation.isPending}>
                  {updateMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : null}
                  <span>{updateMutation.isPending ? 'Saving...' : 'Save Profile Changes'}</span>
                </Button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </CustomerAccountShell>
  );
}
