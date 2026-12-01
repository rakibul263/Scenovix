'use client';

import { createGenreSchema, type GenreDto } from '@scenovix/shared';
import { Archive, ArchiveRestore, Edit3, Plus, Search, Tag } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/components/ui/toast';
import {
  useAdminGenres,
  useCreateGenre,
  useUpdateGenre,
  useUpdateGenreStatus,
} from '@/hooks/use-movies-showtimes';

function toSlug(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function GenreRowActions({
  genre,
  onEdit,
}: {
  genre: GenreDto;
  onEdit: (genre: GenreDto) => void;
}) {
  const { toast } = useToast();
  const statusMutation = useUpdateGenreStatus(genre.id);

  return (
    <div className="flex items-center justify-end gap-2">
      <Button type="button" size="xs" variant="outline" onClick={() => onEdit(genre)}>
        <Edit3 className="h-3.5 w-3.5" />
        Edit
      </Button>
      <Button
        type="button"
        size="xs"
        variant={genre.isActive ? 'ghost' : 'secondary'}
        disabled={statusMutation.isPending}
        onClick={async () => {
          try {
            await statusMutation.mutateAsync(!genre.isActive);
            toast({
              variant: 'success',
              title: genre.isActive ? 'Genre archived' : 'Genre restored',
              description: `${genre.name} has been ${genre.isActive ? 'archived' : 'reactivated'}.`,
            });
          } catch (error) {
            toast({
              variant: 'error',
              title: 'Status update failed',
              description: error instanceof Error ? error.message : 'Unable to update genre.',
            });
          }
        }}
      >
        {genre.isActive ? (
          <>
            <Archive className="h-3.5 w-3.5" />
            Archive
          </>
        ) : (
          <>
            <ArchiveRestore className="h-3.5 w-3.5" />
            Restore
          </>
        )}
      </Button>
    </div>
  );
}

export function GenreManager() {
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [editingGenre, setEditingGenre] = useState<GenreDto | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEditedManually, setSlugEditedManually] = useState(false);
  const [description, setDescription] = useState('');

  const genresQuery = useAdminGenres({
    limit: 100,
    search,
    status: statusFilter,
  });
  const createMutation = useCreateGenre();
  const updateMutation = useUpdateGenre(editingGenre?.id ?? '');

  const resetForm = () => {
    setEditingGenre(null);
    setName('');
    setSlug('');
    setSlugEditedManually(false);
    setDescription('');
  };

  const handleStartEdit = (genre: GenreDto) => {
    setEditingGenre(genre);
    setName(genre.name);
    setSlug(genre.slug);
    setSlugEditedManually(true);
    setDescription(genre.description ?? '');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = createGenreSchema.safeParse({ name, slug, description });
    if (!parsed.success) {
      toast({
        variant: 'error',
        title: 'Validation error',
        description: parsed.error.issues[0]?.message ?? 'Check genre fields.',
      });
      return;
    }

    try {
      if (editingGenre) {
        await updateMutation.mutateAsync(parsed.data);
        toast({
          variant: 'success',
          title: 'Genre updated',
          description: `${parsed.data.name} saved cleanly.`,
        });
      } else {
        await createMutation.mutateAsync(parsed.data);
        toast({
          variant: 'success',
          title: 'Genre created',
          description: `${parsed.data.name} added to the reusable metadata catalogue.`,
        });
      }
      resetForm();
    } catch (error) {
      toast({
        variant: 'error',
        title: editingGenre ? 'Update failed' : 'Create failed',
        description: error instanceof Error ? error.message : 'Unable to save genre.',
      });
    }
  };

  const items = genresQuery.data?.items ?? [];

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Tag className="text-primary h-4 w-4" />
            {editingGenre ? `Edit Genre · ${editingGenre.name}` : 'Create New Genre'}
          </CardTitle>
          <CardDescription>
            Manage reusable genres with unique URL slugs for movies and public filters.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="genre-name">Genre Name</Label>
              <Input
                id="genre-name"
                value={name}
                onChange={(e) => {
                  const next = e.target.value;
                  setName(next);
                  if (!slugEditedManually) {
                    setSlug(toSlug(next));
                  }
                }}
                placeholder="e.g. Science Fiction"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="genre-slug">Unique Slug</Label>
              <Input
                id="genre-slug"
                value={slug}
                onChange={(e) => {
                  setSlugEditedManually(true);
                  setSlug(e.target.value.toLowerCase());
                }}
                placeholder="e.g. science-fiction"
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="genre-description">Description</Label>
              <Textarea
                id="genre-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional genre classification notes..."
              />
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending}>
                <Plus className="h-4 w-4" />
                {editingGenre ? 'Save Genre' : 'Create Genre'}
              </Button>
              {editingGenre ? (
                <Button type="button" variant="outline" onClick={resetForm}>
                  Cancel Edit
                </Button>
              ) : null}
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Genre Directory ({items.length})</CardTitle>
              <CardDescription>
                Active genres appear in movie forms and customer catalogue filters.
              </CardDescription>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-52">
                <Search className="text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 h-4 w-4" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search genres..."
                  className="pl-8"
                />
              </div>
              <select
                aria-label="Filter genre status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'archived')}
                className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
              >
                <option value="all">All Statuses</option>
                <option value="active">Active Only</option>
                <option value="archived">Archived Only</option>
              </select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead>Movies</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-muted-foreground py-8 text-center text-sm">
                    {genresQuery.isLoading ? 'Loading genres...' : 'No genres match your filters.'}
                  </TableCell>
                </TableRow>
              ) : (
                items.map((genre) => (
                  <TableRow key={genre.id}>
                    <TableCell>
                      <p className="font-medium">{genre.name}</p>
                      {genre.description ? (
                        <p className="text-muted-foreground line-clamp-1 text-xs">
                          {genre.description}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{genre.slug}</TableCell>
                    <TableCell>{genre.movieCount}</TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          genre.isActive
                            ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                            : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                        }
                      >
                        {genre.isActive ? 'ACTIVE' : 'ARCHIVED'}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <GenreRowActions genre={genre} onEdit={handleStartEdit} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
