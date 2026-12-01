'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  type AdminCinemaDetailDto,
  type CreateCinemaInput,
  createCinemaSchema,
  type UpdateCinemaInput,
  updateCinemaSchema,
} from '@scenovix/shared';
import { AlertCircle, Loader2, Save } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { type Resolver, useForm } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useAdminBranches } from '@/hooks/use-admin';
import { useCreateCinema, useUpdateCinema } from '@/hooks/use-cinema-layouts';
import { ApiClientError } from '@/lib/api-client';

export function CinemaForm({
  mode,
  initialCinema,
  defaultBranchId,
}: {
  mode: 'create' | 'edit';
  initialCinema?: AdminCinemaDetailDto;
  defaultBranchId?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const branchesQuery = useAdminBranches({ page: 1, limit: 100 });
  const createMutation = useCreateCinema();
  const updateMutation = useUpdateCinema(initialCinema?.id ?? '');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const resolver = (
    mode === 'create' ? zodResolver(createCinemaSchema) : zodResolver(updateCinemaSchema)
  ) as Resolver<CreateCinemaInput>;

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CreateCinemaInput>({
    resolver,
    defaultValues: initialCinema
      ? {
          branchId: initialCinema.branchId,
          name: initialCinema.name,
          code: initialCinema.code,
          locationWithinBranch: initialCinema.locationWithinBranch ?? '',
          description: initialCinema.description ?? '',
          status: initialCinema.status === 'ARCHIVED' ? 'INACTIVE' : initialCinema.status,
        }
      : {
          branchId: defaultBranchId ?? '',
          name: '',
          code: '',
          locationWithinBranch: '',
          description: '',
          status: 'ACTIVE',
        },
  });

  const activeBranches = (branchesQuery.data?.items ?? []).filter((b) => b.status !== 'ARCHIVED');

  const onSubmit = async (values: CreateCinemaInput) => {
    setSubmitError(null);
    try {
      if (mode === 'create') {
        const created = await createMutation.mutateAsync({
          ...values,
          code: values.code.trim().toUpperCase(),
        });
        toast({
          title: 'Cinema created',
          description: `${created.name} (${created.code}) is now ready for screens.`,
          variant: 'success',
        });
        router.push(`/admin/cinemas/${created.id}`);
        return;
      }

      const updatePayload: UpdateCinemaInput = {
        name: values.name,
        code: values.code.trim().toUpperCase(),
        locationWithinBranch: values.locationWithinBranch,
        description: values.description,
        status: values.status,
      };
      const updated = await updateMutation.mutateAsync(updatePayload);
      toast({
        title: 'Cinema updated',
        description: `${updated.name} changes saved.`,
        variant: 'success',
      });
      router.push(`/admin/cinemas/${updated.id}`);
    } catch (error) {
      const msg =
        error instanceof ApiClientError ? error.message : 'Unable to save cinema details.';
      setSubmitError(msg);
      toast({ title: 'Save failed', description: msg, variant: 'error' });
    }
  };

  const busy = isSubmitting || createMutation.isPending || updateMutation.isPending;

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mx-auto max-w-3xl space-y-6">
      {submitError ? (
        <div
          role="alert"
          className="border-destructive/50 bg-destructive/10 text-destructive flex items-start gap-2.5 rounded-xl border p-4 text-sm"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Cinema Hall / Zone Configuration</CardTitle>
          <CardDescription>
            Group auditorium screens under branch cinema zones without hardcoding branch limits.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cinema-branch">Assigned Branch *</Label>
            <Select id="cinema-branch" disabled={mode === 'edit'} {...register('branchId')}>
              <option value="">Select branch...</option>
              {activeBranches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name} ({branch.code})
                </option>
              ))}
            </Select>
            {errors.branchId ? (
              <p className="text-destructive text-xs">{errors.branchId.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cinema-name">Cinema Name *</Label>
            <Input
              id="cinema-name"
              placeholder="Cinema Hall A — North Wing"
              {...register('name')}
            />
            {errors.name ? <p className="text-destructive text-xs">{errors.name.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cinema-code">Unique Cinema Code *</Label>
            <Input
              id="cinema-code"
              placeholder="HALL-A"
              className="font-mono uppercase"
              {...register('code')}
            />
            {errors.code ? <p className="text-destructive text-xs">{errors.code.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cinema-location">Location within Branch</Label>
            <Input
              id="cinema-location"
              placeholder="Level 3, West Atrium"
              {...register('locationWithinBranch')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="cinema-status">Cinema Status *</Label>
            <Select id="cinema-status" {...register('status')}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="MAINTENANCE">Maintenance</option>
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="cinema-description">Description</Label>
            <Textarea
              id="cinema-description"
              placeholder="Notes about access routes, amenities, or projection formats."
              {...register('description')}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-end gap-3">
        <Button type="button" variant="outline" asChild>
          <Link href={initialCinema ? `/admin/cinemas/${initialCinema.id}` : '/admin/cinemas'}>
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
              {mode === 'create' ? 'Create Cinema' : 'Save Changes'}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
