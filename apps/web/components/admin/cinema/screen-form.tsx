'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  type AdminScreenDetailDto,
  type CreateScreenInput,
  createScreenSchema,
  SCREEN_ORIENTATION_VALUES,
  SCREEN_TYPE_VALUES,
  type UpdateScreenInput,
  updateScreenSchema,
} from '@scenovix/shared';
import { AlertCircle, Loader2, Save } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { type Resolver, useForm, useWatch } from 'react-hook-form';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import { useAdminBranches } from '@/hooks/use-admin';
import { useAdminCinemas, useCreateScreen, useUpdateScreen } from '@/hooks/use-cinema-layouts';
import { ApiClientError } from '@/lib/api-client';

import { formatScreenTypeLabel } from './cinema-status-badges';

export function ScreenForm({
  mode,
  initialScreen,
  defaultBranchId,
  defaultCinemaId,
}: {
  mode: 'create' | 'edit';
  initialScreen?: AdminScreenDetailDto;
  defaultBranchId?: string;
  defaultCinemaId?: string;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const branchesQuery = useAdminBranches({ page: 1, limit: 100 });
  const cinemasQuery = useAdminCinemas({ page: 1, limit: 100 });
  const createMutation = useCreateScreen();
  const updateMutation = useUpdateScreen(initialScreen?.id ?? '');
  const [submitError, setSubmitError] = useState<string | null>(null);

  const resolver = (
    mode === 'create' ? zodResolver(createScreenSchema) : zodResolver(updateScreenSchema)
  ) as Resolver<CreateScreenInput>;

  const {
    control,
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateScreenInput>({
    resolver,
    defaultValues: initialScreen
      ? {
          branchId: initialScreen.branchId,
          cinemaId: initialScreen.cinemaId,
          name: initialScreen.name,
          code: initialScreen.code ?? `SCR-${initialScreen.screenNumber}`,
          screenNumber: initialScreen.screenNumber,
          screenType: initialScreen.screenType,
          customTypeLabel: initialScreen.customTypeLabel ?? '',
          description: initialScreen.description ?? '',
          orientation: initialScreen.orientation,
          screenWidth: Number(initialScreen.screenWidth),
          screenHeight: Number(initialScreen.screenHeight),
          defaultTurnaroundMinutes: initialScreen.defaultTurnaroundMinutes,
          status: initialScreen.status,
        }
      : {
          branchId: defaultBranchId ?? '',
          cinemaId: defaultCinemaId ?? '',
          name: '',
          code: '',
          screenType: 'STANDARD_2D',
          customTypeLabel: '',
          description: '',
          orientation: 'FRONT_CENTER',
          screenWidth: 14,
          screenHeight: 7.5,
          defaultTurnaroundMinutes: 20,
          status: 'ACTIVE',
        },
  });

  const selectedBranchId = useWatch({ control, name: 'branchId' });
  const selectedType = useWatch({ control, name: 'screenType' });

  const filteredCinemas = useMemo(() => {
    const items = (cinemasQuery.data?.items ?? []).filter((c) => c.status !== 'ARCHIVED');
    if (!selectedBranchId) {
      return items;
    }
    return items.filter((c) => c.branchId === selectedBranchId);
  }, [cinemasQuery.data?.items, selectedBranchId]);

  const onSubmit = async (values: CreateScreenInput) => {
    setSubmitError(null);
    try {
      if (mode === 'create') {
        const created = await createMutation.mutateAsync({
          ...values,
          code: values.code.trim().toUpperCase(),
        });
        toast({
          title: 'Screen created',
          description: `${created.name} is ready for dynamic seat layout editing.`,
          variant: 'success',
        });
        router.push(`/admin/screens/${created.id}`);
        return;
      }

      const updatePayload: UpdateScreenInput = {
        name: values.name,
        code: values.code.trim().toUpperCase(),
        screenNumber: values.screenNumber,
        screenType: values.screenType,
        customTypeLabel: values.customTypeLabel,
        description: values.description,
        orientation: values.orientation,
        screenWidth: values.screenWidth,
        screenHeight: values.screenHeight,
        defaultTurnaroundMinutes: values.defaultTurnaroundMinutes,
        status: values.status,
      };
      const updated = await updateMutation.mutateAsync(updatePayload);
      toast({
        title: 'Screen updated',
        description: `${updated.name} configuration saved.`,
        variant: 'success',
      });
      router.push(`/admin/screens/${updated.id}`);
    } catch (error) {
      const msg = error instanceof ApiClientError ? error.message : 'Unable to save screen.';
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
          <CardTitle className="text-base">Auditorium / Screen Specification</CardTitle>
          <CardDescription>
            Capacity is always derived dynamically from active sellable seats in the published
            layout.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="screen-branch">Branch *</Label>
            <Select
              id="screen-branch"
              disabled={mode === 'edit'}
              {...register('branchId', {
                onChange: (e) => {
                  if (mode === 'create') {
                    setValue('cinemaId', '');
                    const matching = (cinemasQuery.data?.items ?? []).filter(
                      (c) => c.branchId === e.target.value && c.status !== 'ARCHIVED',
                    );
                    if (matching.length === 1 && matching[0]) {
                      setValue('cinemaId', matching[0].id);
                    }
                  }
                },
              })}
            >
              <option value="">Select branch...</option>
              {(branchesQuery.data?.items ?? [])
                .filter((b) => b.status !== 'ARCHIVED')
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
            </Select>
            {errors.branchId ? (
              <p className="text-destructive text-xs">{errors.branchId.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="screen-cinema">Cinema *</Label>
            <Select
              id="screen-cinema"
              disabled={mode === 'edit'}
              {...register('cinemaId', {
                onChange: (e) => {
                  const chosen = (cinemasQuery.data?.items ?? []).find(
                    (c) => c.id === e.target.value,
                  );
                  if (chosen && mode === 'create') {
                    setValue('branchId', chosen.branchId);
                  }
                },
              })}
            >
              <option value="">Select cinema...</option>
              {filteredCinemas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.code})
                </option>
              ))}
            </Select>
            {errors.cinemaId ? (
              <p className="text-destructive text-xs">{errors.cinemaId.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="screen-name">Screen Name *</Label>
            <Input id="screen-name" placeholder="Screen 1 — Laser IMAX" {...register('name')} />
            {errors.name ? <p className="text-destructive text-xs">{errors.name.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="screen-code">Unique Screen Code *</Label>
            <Input
              id="screen-code"
              placeholder="SCR-01"
              className="font-mono uppercase"
              {...register('code')}
            />
            {errors.code ? <p className="text-destructive text-xs">{errors.code.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="screen-type">Screen Format / Classification *</Label>
            <Select id="screen-type" {...register('screenType')}>
              {SCREEN_TYPE_VALUES.map((typeVal) => (
                <option key={typeVal} value={typeVal}>
                  {formatScreenTypeLabel(typeVal)}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="screen-orientation">Screen Orientation *</Label>
            <Select id="screen-orientation" {...register('orientation')}>
              {SCREEN_ORIENTATION_VALUES.map((ori) => (
                <option key={ori} value={ori}>
                  {ori.replaceAll('_', ' ')}
                </option>
              ))}
            </Select>
          </div>

          {selectedType === 'CUSTOM' ? (
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="screen-custom-label">Custom Screen Classification Label</Label>
              <Input
                id="screen-custom-label"
                placeholder="Boutique Lounge / Rooftop LED"
                {...register('customTypeLabel')}
              />
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="screen-number">Screen Number (Auto if blank)</Label>
            <Input
              id="screen-number"
              type="number"
              min={1}
              placeholder="Auto"
              {...register('screenNumber', {
                setValueAs: (val) => (val === '' || val === undefined ? undefined : Number(val)),
              })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="screen-status">Screen Status *</Label>
            <Select id="screen-status" {...register('status')}>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
              <option value="MAINTENANCE">Maintenance</option>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="screen-width">Screen Width (m)</Label>
            <Input
              id="screen-width"
              type="number"
              step="0.1"
              {...register('screenWidth', { valueAsNumber: true })}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="screen-height">Screen Height (m)</Label>
            <Input
              id="screen-height"
              type="number"
              step="0.1"
              {...register('screenHeight', { valueAsNumber: true })}
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="screen-description">Description</Label>
            <Textarea
              id="screen-description"
              placeholder="Projection notes, sound system details, acoustic configuration..."
              {...register('description')}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-end gap-3">
        <Button type="button" variant="outline" asChild>
          <Link href={initialScreen ? `/admin/screens/${initialScreen.id}` : '/admin/screens'}>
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
              {mode === 'create' ? 'Create Screen' : 'Save Changes'}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}
