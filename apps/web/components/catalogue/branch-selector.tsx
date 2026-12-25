'use client';

import { Building2, Check, ChevronDown, MapPin, RefreshCw, Search, X } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { useBranchPreference } from '@/providers/branch-preference-provider';

export function BranchSelector({
  compact = false,
  className,
}: {
  compact?: boolean;
  className?: string;
}) {
  const {
    branches,
    isLoadingBranches,
    isErrorBranches,
    selectedBranchId,
    selectedBranch,
    setSelectedBranchId,
    clearSelectedBranch,
    refetchBranches,
  } = useBranchPreference();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filteredBranches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return branches;
    return branches.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.city.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        (b.area ?? '').toLowerCase().includes(q),
    );
  }, [branches, query]);

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        aria-label="Select cinema branch"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={cn(
          'border-border/80 bg-card/70 hover:bg-accent/70 shrink-0 justify-between gap-2 text-xs font-medium whitespace-nowrap',
          !compact && 'max-w-[165px] xl:max-w-[205px]',
          className,
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          <MapPin className="text-primary h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {selectedBranch
              ? compact
                ? selectedBranch.city
                : `${selectedBranch.name} · ${selectedBranch.city}`
              : isLoadingBranches
                ? 'Loading branches...'
                : 'All Branches'}
          </span>
        </span>
        <ChevronDown className="text-muted-foreground h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="text-primary h-5 w-5" aria-hidden="true" />
              Select Your Cinema Branch
            </DialogTitle>
            <DialogDescription>
              Choose a preferred Scenovix location to personalize browse filters and local
              showtimes. This is a browsing preference only.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="relative">
              <Search
                className="text-muted-foreground pointer-events-none absolute top-2.5 left-3 h-4 w-4"
                aria-hidden="true"
              />
              <Input
                aria-label="Search cinema branches"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by cinema name, city, or area..."
                className="pl-9"
              />
            </div>

            {selectedBranchId ? (
              <div className="bg-primary/10 border-primary/30 flex items-center justify-between rounded-lg border px-3 py-2 text-xs">
                <span>
                  Preferred cinema: <strong>{selectedBranch?.name ?? 'Selected'}</strong>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  onClick={() => {
                    clearSelectedBranch();
                    setOpen(false);
                  }}
                >
                  <X className="h-3.5 w-3.5" />
                  Show All Branches
                </Button>
              </div>
            ) : null}

            <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
              {isLoadingBranches ? (
                <div className="space-y-2">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="bg-muted/60 h-16 animate-pulse rounded-lg" />
                  ))}
                </div>
              ) : isErrorBranches ? (
                <div className="border-border/80 rounded-lg border border-dashed p-5 text-center text-sm">
                  <p className="text-muted-foreground mb-3">
                    Unable to load active cinema locations right now.
                  </p>
                  <Button type="button" size="sm" variant="outline" onClick={refetchBranches}>
                    <RefreshCw className="h-3.5 w-3.5" />
                    Retry
                  </Button>
                </div>
              ) : filteredBranches.length === 0 ? (
                <div className="border-border/80 text-muted-foreground rounded-lg border border-dashed p-6 text-center text-sm">
                  {branches.length === 0
                    ? 'No active cinema branches are currently published.'
                    : 'No cinema branches matched your search.'}
                </div>
              ) : (
                filteredBranches.map((branch) => {
                  const isSelected = branch.id === selectedBranchId;
                  return (
                    <div
                      key={branch.id}
                      className={cn(
                        'flex items-center justify-between gap-3 rounded-lg border p-3 transition-colors',
                        isSelected
                          ? 'border-primary bg-primary/10'
                          : 'border-border/80 bg-card/60 hover:border-border hover:bg-accent/50',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBranchId(branch.id);
                          setOpen(false);
                        }}
                        className="min-w-0 flex-1 text-left focus-visible:outline-none"
                      >
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold">{branch.name}</span>
                          <span className="bg-secondary text-muted-foreground rounded px-1.5 py-0.5 font-mono text-[10px]">
                            {branch.code}
                          </span>
                        </div>
                        <p className="text-muted-foreground mt-0.5 truncate text-xs">
                          {branch.area ? `${branch.area}, ` : ''}
                          {branch.city}, {branch.country} · {branch.timezone}
                        </p>
                      </button>

                      <div className="flex shrink-0 items-center gap-2">
                        <Link
                          href={`/branches/${branch.slug}`}
                          onClick={() => setOpen(false)}
                          className="text-muted-foreground hover:text-foreground text-xs underline-offset-4 hover:underline"
                        >
                          Details
                        </Link>
                        {isSelected ? (
                          <span className="bg-primary text-primary-foreground flex h-6 w-6 items-center justify-center rounded-full">
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
