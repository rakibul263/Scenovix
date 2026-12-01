'use client';

import type { SeatCategoryDto } from '@scenovix/shared';
import { Armchair, Loader2, Pencil, Plus } from 'lucide-react';
import { useState } from 'react';

import { EmptyStateCard } from '@/components/admin/status-badges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useToast } from '@/components/ui/toast';
import {
  useCreateSeatCategory,
  useSeatCategories,
  useUpdateSeatCategory,
  useUpdateSeatCategoryStatus,
} from '@/hooks/use-cinema-layouts';
import { ApiClientError } from '@/lib/api-client';

interface CategoryDraft {
  code: string;
  name: string;
  categoryType: string;
  description: string;
  colorHex: string;
  basePriceMultiplier: string;
  isAccessibleDefault: boolean;
  isSellable: boolean;
  displayOrder: number;
}

const DEFAULT_DRAFT: CategoryDraft = {
  code: '',
  name: '',
  categoryType: 'CUSTOM',
  description: '',
  colorHex: '#8b5cf6',
  basePriceMultiplier: '1.00',
  isAccessibleDefault: false,
  isSellable: true,
  displayOrder: 10,
};

export function SeatCategoryManager() {
  const { toast } = useToast();
  const categoriesQuery = useSeatCategories(true);
  const createMutation = useCreateSeatCategory();
  const updateMutation = useUpdateSeatCategory();
  const statusMutation = useUpdateSeatCategoryStatus();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SeatCategoryDto | null>(null);
  const [draft, setDraft] = useState<CategoryDraft>(DEFAULT_DRAFT);

  const openCreate = () => {
    setEditing(null);
    setDraft(DEFAULT_DRAFT);
    setDialogOpen(true);
  };

  const openEdit = (category: SeatCategoryDto) => {
    setEditing(category);
    setDraft({
      code: category.code,
      name: category.name,
      categoryType: category.categoryType,
      description: category.description ?? '',
      colorHex: category.colorHex ?? '#64748b',
      basePriceMultiplier: category.basePriceMultiplier,
      isAccessibleDefault: category.isAccessibleDefault,
      isSellable: category.isSellable,
      displayOrder: category.displayOrder,
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        code: draft.code.trim().toUpperCase(),
        name: draft.name.trim(),
        categoryType: draft.categoryType,
        description: draft.description,
        colorHex: draft.colorHex,
        basePriceMultiplier: Number(draft.basePriceMultiplier) || 1,
        isAccessibleDefault: draft.isAccessibleDefault,
        isSellable: draft.isSellable,
        isActive: true,
        displayOrder: Number(draft.displayOrder) || 0,
      };

      if (editing) {
        await updateMutation.mutateAsync({ categoryId: editing.id, payload });
        toast({
          title: 'Category updated',
          description: `${payload.name} saved cleanly.`,
          variant: 'success',
        });
      } else {
        await createMutation.mutateAsync(payload);
        toast({
          title: 'Seat category created',
          description: `${payload.name} (${payload.code}) is now available in the Layout Builder.`,
          variant: 'success',
        });
      }
      setDialogOpen(false);
    } catch (error) {
      toast({
        title: 'Save failed',
        description:
          error instanceof ApiClientError ? error.message : 'Unable to save seat category.',
        variant: 'error',
      });
    }
  };

  const handleToggleStatus = async (cat: SeatCategoryDto) => {
    try {
      await statusMutation.mutateAsync({ categoryId: cat.id, isActive: !cat.isActive });
      toast({
        title: cat.isActive ? 'Category deactivated' : 'Category activated',
        description: `${cat.name} status updated.`,
        variant: 'success',
      });
    } catch (error) {
      toast({
        title: 'Status update failed',
        description:
          error instanceof ApiClientError ? error.message : 'Unable to change category status.',
        variant: 'error',
      });
    }
  };

  const items = categoriesQuery.data ?? [];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base">Configured Seat Categories</CardTitle>
            <CardDescription>
              Shared category colors and optional base multipliers used across the Layout Builder
              and Interactive Preview.
            </CardDescription>
          </div>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New Category
          </Button>
        </CardHeader>
        <CardContent>
          {categoriesQuery.isLoading ? (
            <div className="text-muted-foreground flex items-center justify-center gap-2 py-12 text-sm">
              <Loader2 className="text-primary h-5 w-5 animate-spin" />
              <span>Loading seat categories...</span>
            </div>
          ) : items.length === 0 ? (
            <EmptyStateCard
              icon={<Armchair className="h-8 w-8" />}
              title="No seat categories created yet"
              description="Create STANDARD, PREMIUM, VIP, RECLINER, ACCESSIBLE, or custom categories to classify layout seats."
              action={
                <Button size="sm" onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  Create Seat Category
                </Button>
              }
            />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Color &amp; Name</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Multiplier</TableHead>
                  <TableHead>Sellable</TableHead>
                  <TableHead>Accessible Default</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((cat) => (
                  <TableRow key={cat.id}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <span
                          className="border-border inline-block h-4 w-4 rounded-sm border"
                          style={{ backgroundColor: cat.colorHex ?? '#64748b' }}
                        />
                        <div>
                          <p className="font-medium">{cat.name}</p>
                          {cat.description ? (
                            <p className="text-muted-foreground max-w-xs truncate text-xs">
                              {cat.description}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs">{cat.code}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {cat.categoryType}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {cat.basePriceMultiplier}x
                    </TableCell>
                    <TableCell className="text-xs">
                      {cat.isSellable ? 'Yes' : 'Non-sellable'}
                    </TableCell>
                    <TableCell className="text-xs">
                      {cat.isAccessibleDefault ? 'Accessible' : 'Standard'}
                    </TableCell>
                    <TableCell>
                      <Badge
                        className={
                          cat.isActive
                            ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                            : 'border-zinc-500/30 bg-zinc-500/15 text-zinc-300'
                        }
                      >
                        {cat.isActive ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => openEdit(cat)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="xs"
                          onClick={() => void handleToggleStatus(cat)}
                        >
                          {cat.isActive ? 'Deactivate' : 'Activate'}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Seat Category' : 'Create Seat Category'}</DialogTitle>
            <DialogDescription>
              Configure display color, optional multiplier metadata, and sellability rules.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => void handleSave(e)} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="cat-name">Category Name *</Label>
                <Input
                  id="cat-name"
                  required
                  value={draft.name}
                  onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Recliner Lounge"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cat-code">Category Code *</Label>
                <Input
                  id="cat-code"
                  required
                  className="font-mono uppercase"
                  value={draft.code}
                  onChange={(e) => setDraft((p) => ({ ...p, code: e.target.value }))}
                  placeholder="RECLINER"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="cat-type">Classification</Label>
                <Select
                  id="cat-type"
                  value={draft.categoryType}
                  onChange={(e) => setDraft((p) => ({ ...p, categoryType: e.target.value }))}
                >
                  <option value="STANDARD">STANDARD</option>
                  <option value="PREMIUM">PREMIUM</option>
                  <option value="VIP">VIP</option>
                  <option value="RECLINER">RECLINER</option>
                  <option value="ACCESSIBLE">ACCESSIBLE</option>
                  <option value="CUSTOM">CUSTOM</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cat-color">Display Color *</Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="cat-color"
                    value={draft.colorHex}
                    onChange={(e) => setDraft((p) => ({ ...p, colorHex: e.target.value }))}
                    className="font-mono"
                  />
                  <input
                    type="color"
                    aria-label="Color swatch"
                    value={draft.colorHex}
                    onChange={(e) => setDraft((p) => ({ ...p, colorHex: e.target.value }))}
                    className="h-9 w-10 cursor-pointer rounded border bg-transparent"
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="cat-multiplier">Base Multiplier</Label>
                <Input
                  id="cat-multiplier"
                  type="number"
                  step="0.05"
                  min="0.10"
                  value={draft.basePriceMultiplier}
                  onChange={(e) => setDraft((p) => ({ ...p, basePriceMultiplier: e.target.value }))}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="cat-desc">Description</Label>
              <Input
                id="cat-desc"
                value={draft.description}
                onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
                placeholder="Luxury motorized recliner with extra legroom"
              />
            </div>

            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.isSellable}
                  onChange={(e) => setDraft((p) => ({ ...p, isSellable: e.target.checked }))}
                  className="accent-primary h-4 w-4"
                />
                <span>Count as Sellable Capacity</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={draft.isAccessibleDefault}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, isAccessibleDefault: e.target.checked }))
                  }
                  className="accent-primary h-4 w-4"
                />
                <span>Accessible Seat Default</span>
              </label>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                {createMutation.isPending || updateMutation.isPending
                  ? 'Saving...'
                  : 'Save Category'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
