'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  type AdminBranchDetailDto,
  type CreateBranchInput,
  createBranchSchema,
  OPERATING_DAYS,
  type UpdateBranchInput,
  updateBranchSchema,
} from '@scenovix/shared';
import { AlertCircle, Loader2, Save } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { type Resolver, useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useAdminEmployees, useCreateBranch, useUpdateBranch } from '@/hooks/use-admin';
import { ApiClientError } from '@/lib/api-client';
import { cn } from '@/lib/utils';

type BranchFormValues = CreateBranchInput;

function slugifyBranchName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160);
}

export function BranchForm({
  mode,
  initialBranch,
}: {
  mode: 'create' | 'edit';
  initialBranch?: AdminBranchDetailDto;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const createBranchMutation = useCreateBranch();
  const updateBranchMutation = useUpdateBranch(initialBranch?.id ?? '');
  const employeesQuery = useAdminEmployees({ page: 1, limit: 100 });

  const [slugTouched, setSlugTouched] = useState(mode === 'edit');
  const [managerMode, setManagerMode] = useState<'none' | 'existing' | 'new'>(
    initialBranch?.manager?.id ? 'existing' : 'none',
  );
  const [newManager, setNewManager] = useState({
    fullName: '',
    email: '',
    phone: '',
    employeeCode: '',
  });
  const [submitError, setSubmitError] = useState<string | null>(null);

  const resolver = (
    mode === 'create' ? zodResolver(createBranchSchema) : zodResolver(updateBranchSchema)
  ) as Resolver<BranchFormValues>;

  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<BranchFormValues>({
    resolver,
    defaultValues: initialBranch
      ? {
          name: initialBranch.name,
          code: initialBranch.code,
          slug: initialBranch.slug,
          description: initialBranch.description ?? '',
          logoUrl: initialBranch.logoUrl ?? '',
          email: initialBranch.email ?? '',
          phone: initialBranch.phone ?? '',
          alternativePhone: initialBranch.alternativePhone ?? '',
          website: initialBranch.website ?? '',
          country: initialBranch.country,
          stateDivision: initialBranch.stateDivision ?? '',
          city: initialBranch.city,
          area: initialBranch.area ?? '',
          address: initialBranch.address,
          postalCode: initialBranch.postalCode ?? '',
          latitude: initialBranch.latitude ?? '',
          longitude: initialBranch.longitude ?? '',
          timezone: initialBranch.timezone,
          currency: initialBranch.currency,
          openingTime: initialBranch.openingTime.slice(0, 5),
          closingTime: initialBranch.closingTime.slice(0, 5),
          operatingDays: initialBranch.operatingDays as BranchFormValues['operatingDays'],
          status: initialBranch.status === 'ARCHIVED' ? 'INACTIVE' : initialBranch.status,
          managerUserId: initialBranch.manager?.id ?? '',
        }
      : {
          name: '',
          code: '',
          slug: '',
          description: '',
          logoUrl: '',
          email: '',
          phone: '',
          alternativePhone: '',
          website: '',
          country: 'Bangladesh',
          stateDivision: '',
          city: '',
          area: '',
          address: '',
          postalCode: '',
          latitude: '',
          longitude: '',
          timezone: 'Asia/Dhaka',
          currency: 'USD',
          openingTime: '09:00',
          closingTime: '23:30',
          operatingDays: [...OPERATING_DAYS],
          status: 'ACTIVE',
          managerUserId: '',
        },
  });

  const watchedName = useWatch({ control, name: 'name' });
  const watchedDays = useWatch({ control, name: 'operatingDays' }) ?? [];

  useEffect(() => {
    if (mode === 'create' && !slugTouched) {
      setValue('slug', slugifyBranchName(watchedName || ''), { shouldValidate: false });
    }
  }, [mode, setValue, slugTouched, watchedName]);

  const toggleDay = (day: (typeof OPERATING_DAYS)[number]) => {
    const nextDays = watchedDays.includes(day)
      ? watchedDays.filter((item) => item !== day)
      : [...watchedDays, day];
    setValue('operatingDays', nextDays as BranchFormValues['operatingDays'], {
      shouldValidate: true,
    });
  };

  const onSubmit = async (values: BranchFormValues) => {
    setSubmitError(null);

    try {
      if (mode === 'create') {
        const payload: CreateBranchInput = {
          ...values,
          code: values.code.trim().toUpperCase(),
          currency: values.currency.trim().toUpperCase(),
          managerUserId: managerMode === 'existing' ? values.managerUserId : undefined,
          newManager:
            managerMode === 'new'
              ? {
                  fullName: newManager.fullName.trim(),
                  email: newManager.email.trim(),
                  phone: newManager.phone.trim() || undefined,
                  employeeCode: newManager.employeeCode.trim().toUpperCase(),
                }
              : undefined,
        };

        const created = await createBranchMutation.mutateAsync(payload);
        toast({
          title: 'Branch created',
          description: `${created.name} (${created.code}) is now registered.`,
          variant: 'success',
        });
        router.push(`/admin/branches/${created.id}`);
        return;
      }

      const updatePayload: UpdateBranchInput = {
        ...values,
        code: values.code.trim().toUpperCase(),
        currency: values.currency.trim().toUpperCase(),
        managerUserId: managerMode === 'existing' ? values.managerUserId : '',
      };

      const updated = await updateBranchMutation.mutateAsync(updatePayload);
      toast({
        title: 'Branch updated',
        description: `${updated.name} configuration saved.`,
        variant: 'success',
      });
      router.push(`/admin/branches/${updated.id}`);
    } catch (error) {
      const message =
        error instanceof ApiClientError
          ? error.message
          : 'Unable to save branch details. Please review all fields.';
      setSubmitError(message);
      toast({
        title: 'Save failed',
        description: message,
        variant: 'error',
      });
    }
  };

  const busy = isSubmitting || createBranchMutation.isPending || updateBranchMutation.isPending;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
      {submitError ? (
        <div
          role="alert"
          className="border-destructive/50 bg-destructive/10 text-destructive flex items-start gap-2.5 rounded-xl border p-4 text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      ) : null}

      {/* Basic Identity */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">1. Branch Identity</CardTitle>
          <CardDescription>
            Core identification fields shown across admin, POS, and customer booking surfaces.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="branch-name">Branch Name *</Label>
            <Input id="branch-name" placeholder="Scenovix Gulshan Flagship" {...register('name')} />
            {errors.name ? <p className="text-destructive text-xs">{errors.name.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branch-code">Branch Code *</Label>
            <Input
              id="branch-code"
              placeholder="SCX-GLS"
              className="font-mono uppercase"
              {...register('code')}
            />
            {errors.code ? <p className="text-destructive text-xs">{errors.code.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branch-slug">URL Slug *</Label>
            <Input
              id="branch-slug"
              placeholder="scenovix-gulshan-flagship"
              className="font-mono"
              {...register('slug', {
                onChange: () => setSlugTouched(true),
              })}
            />
            {errors.slug ? <p className="text-destructive text-xs">{errors.slug.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branch-status">Initial / Operational Status *</Label>
            <Select id="branch-status" {...register('status')}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="MAINTENANCE">Maintenance</option>
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="branch-logo">Logo URL (Optional)</Label>
            <Input
              id="branch-logo"
              placeholder="https://cdn.scenovix.com/branches/gulshan-logo.png"
              {...register('logoUrl')}
            />
            {errors.logoUrl ? (
              <p className="text-destructive text-xs">{errors.logoUrl.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="branch-description">Description</Label>
            <Textarea
              id="branch-description"
              placeholder="Flagship multiplex featuring Dolby Atmos auditoriums and VIP lounges."
              {...register('description')}
            />
          </div>
        </CardContent>
      </Card>

      {/* Contact & Location */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">2. Contact &amp; Physical Location</CardTitle>
          <CardDescription>Regional address and support details for this venue.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="branch-email">Branch Email</Label>
            <Input
              id="branch-email"
              type="email"
              placeholder="gulshan@scenovix.com"
              {...register('email')}
            />
            {errors.email ? (
              <p className="text-destructive text-xs">{errors.email.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branch-phone">Phone Number</Label>
            <Input id="branch-phone" placeholder="+8801711000001" {...register('phone')} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branch-alt-phone">Alternative Phone</Label>
            <Input
              id="branch-alt-phone"
              placeholder="+88029880001"
              {...register('alternativePhone')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branch-website">Branch Website URL</Label>
            <Input
              id="branch-website"
              placeholder="https://gulshan.scenovix.com"
              {...register('website')}
            />
            {errors.website ? (
              <p className="text-destructive text-xs">{errors.website.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branch-country">Country *</Label>
            <Input id="branch-country" {...register('country')} />
            {errors.country ? (
              <p className="text-destructive text-xs">{errors.country.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branch-division">State / Division</Label>
            <Input
              id="branch-division"
              placeholder="Dhaka Division"
              {...register('stateDivision')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branch-city">City *</Label>
            <Input id="branch-city" placeholder="Dhaka" {...register('city')} />
            {errors.city ? <p className="text-destructive text-xs">{errors.city.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branch-area">Area / District</Label>
            <Input id="branch-area" placeholder="Gulshan 2" {...register('area')} />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="branch-address">Full Street Address *</Label>
            <Input
              id="branch-address"
              placeholder="Plot 42, Road 113, Gulshan Avenue"
              {...register('address')}
            />
            {errors.address ? (
              <p className="text-destructive text-xs">{errors.address.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="branch-postal">Postal Code</Label>
            <Input id="branch-postal" placeholder="1212" {...register('postalCode')} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="branch-lat">Latitude</Label>
              <Input id="branch-lat" placeholder="23.7925" {...register('latitude')} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="branch-lng">Longitude</Label>
              <Input id="branch-lng" placeholder="90.4078" {...register('longitude')} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Operational Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">3. Operational Defaults</CardTitle>
          <CardDescription>
            Timezone, branch currency, standard operating hours, and active days.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="branch-timezone">Timezone *</Label>
              <Input id="branch-timezone" placeholder="Asia/Dhaka" {...register('timezone')} />
              {errors.timezone ? (
                <p className="text-destructive text-xs">{errors.timezone.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="branch-currency">Currency (ISO) *</Label>
              <Input
                id="branch-currency"
                maxLength={3}
                className="font-mono uppercase"
                {...register('currency')}
              />
              {errors.currency ? (
                <p className="text-destructive text-xs">{errors.currency.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="branch-open">Opening Time *</Label>
              <Input id="branch-open" placeholder="09:00" {...register('openingTime')} />
              {errors.openingTime ? (
                <p className="text-destructive text-xs">{errors.openingTime.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="branch-close">Closing Time *</Label>
              <Input id="branch-close" placeholder="23:30" {...register('closingTime')} />
              {errors.closingTime ? (
                <p className="text-destructive text-xs">{errors.closingTime.message}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Operating Days *</Label>
            <div className="flex flex-wrap gap-2">
              {OPERATING_DAYS.map((day) => {
                const selected = watchedDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={cn(
                      'rounded-md border px-3 py-1.5 font-mono text-xs font-medium transition-colors',
                      selected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-border bg-background text-muted-foreground hover:bg-accent',
                    )}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
            {errors.operatingDays ? (
              <p className="text-destructive text-xs">{errors.operatingDays.message}</p>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Manager Assignment */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">4. Branch Manager Assignment</CardTitle>
          <CardDescription>
            Optionally assign an existing employee as Branch Manager
            {mode === 'create' ? ' or create and invite a new manager account immediately.' : '.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant={managerMode === 'none' ? 'default' : 'outline'}
              onClick={() => {
                setManagerMode('none');
                setValue('managerUserId', '');
              }}
            >
              Unassigned
            </Button>
            <Button
              type="button"
              size="sm"
              variant={managerMode === 'existing' ? 'default' : 'outline'}
              onClick={() => setManagerMode('existing')}
            >
              Assign Existing Employee
            </Button>
            {mode === 'create' ? (
              <Button
                type="button"
                size="sm"
                variant={managerMode === 'new' ? 'default' : 'outline'}
                onClick={() => setManagerMode('new')}
              >
                Create &amp; Invite New Manager
              </Button>
            ) : null}
          </div>

          {managerMode === 'existing' ? (
            <div className="space-y-1.5 sm:max-w-md">
              <Label htmlFor="branch-manager-select">Select Manager</Label>
              <Select id="branch-manager-select" {...register('managerUserId')}>
                <option value="">Choose staff member...</option>
                {(employeesQuery.data?.items ?? []).map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.fullName} ({emp.email})
                  </option>
                ))}
              </Select>
            </div>
          ) : null}

          {managerMode === 'new' && mode === 'create' ? (
            <div className="border-border/70 bg-background/50 grid gap-4 rounded-xl border p-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="new-mgr-name">Manager Full Name *</Label>
                <Input
                  id="new-mgr-name"
                  required
                  value={newManager.fullName}
                  onChange={(e) => setNewManager((prev) => ({ ...prev, fullName: e.target.value }))}
                  placeholder="Ayesha Siddiqua"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-mgr-email">Manager Email *</Label>
                <Input
                  id="new-mgr-email"
                  type="email"
                  required
                  value={newManager.email}
                  onChange={(e) => setNewManager((prev) => ({ ...prev, email: e.target.value }))}
                  placeholder="manager@scenovix.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-mgr-code">Employee ID *</Label>
                <Input
                  id="new-mgr-code"
                  required
                  className="font-mono uppercase"
                  value={newManager.employeeCode}
                  onChange={(e) =>
                    setNewManager((prev) => ({ ...prev, employeeCode: e.target.value }))
                  }
                  placeholder="MGR-001"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-mgr-phone">Phone (Optional)</Label>
                <Input
                  id="new-mgr-phone"
                  value={newManager.phone}
                  onChange={(e) => setNewManager((prev) => ({ ...prev, phone: e.target.value }))}
                  placeholder="+8801711999999"
                />
              </div>
              <p className="text-muted-foreground text-xs sm:col-span-2">
                An encrypted single-use onboarding invitation token will be issued without logging
                or returning raw credentials.
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="flex items-center justify-end gap-3">
        <Button type="button" variant="outline" asChild>
          <Link href={initialBranch ? `/admin/branches/${initialBranch.id}` : '/admin/branches'}>
            Cancel
          </Link>
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save className="h-4 w-4" />
              {mode === 'create' ? 'Create Branch' : 'Save Changes'}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
