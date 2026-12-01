'use client';

import {
  ArrowRight,
  Building2,
  Check,
  Clock,
  Globe2,
  MapPin,
  RefreshCw,
  Search,
} from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';

import { CustomerShell } from '@/components/customer/customer-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useBranchPreference } from '@/providers/branch-preference-provider';

export function BranchesDirectoryView() {
  const {
    branches,
    isLoadingBranches,
    isErrorBranches,
    selectedBranchId,
    setSelectedBranchId,
    clearSelectedBranch,
    refetchBranches,
  } = useBranchPreference();
  const [search, setSearch] = useState('');
  const [selectedCity, setSelectedCity] = useState('');

  const cities = useMemo(() => {
    return Array.from(new Set(branches.map((b) => b.city))).sort((a, b) => a.localeCompare(b));
  }, [branches]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter((b) => {
      if (selectedCity && b.city !== selectedCity) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.city.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.address.toLowerCase().includes(q) ||
        (b.area ?? '').toLowerCase().includes(q)
      );
    });
  }, [branches, search, selectedCity]);

  return (
    <CustomerShell>
      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Scenovix Cinema Branches
          </h1>
          <p className="text-muted-foreground text-sm">
            Explore active cinema locations, check operating hours and auditorium formats, and set
            your preferred branch.
          </p>
        </div>

        <section
          aria-label="Filter cinema branches"
          className="bg-card/60 border-border/80 grid gap-3 rounded-xl border p-4 md:grid-cols-3"
        >
          <div className="relative md:col-span-2">
            <Search
              className="text-muted-foreground pointer-events-none absolute top-2.5 left-2.5 h-4 w-4"
              aria-hidden="true"
            />
            <Input
              aria-label="Search cinema branches by name or city"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by branch name, area, address, or city..."
              className="pl-8"
            />
          </div>

          <select
            aria-label="Filter branches by city"
            value={selectedCity}
            onChange={(e) => setSelectedCity(e.target.value)}
            className="border-input bg-background h-9 rounded-md border px-2.5 text-sm"
          >
            <option value="">All Cities</option>
            {cities.map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>
        </section>

        {isLoadingBranches ? (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-muted/60 h-56 animate-pulse rounded-xl" />
            ))}
          </div>
        ) : isErrorBranches ? (
          <Card>
            <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
              <p className="text-base font-semibold">Unable to load cinema branches</p>
              <p className="text-muted-foreground text-sm">
                Please try again to load active Scenovix cinema venues.
              </p>
              <Button type="button" size="sm" variant="outline" onClick={refetchBranches}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Retry
              </Button>
            </CardContent>
          </Card>
        ) : filtered.length === 0 ? (
          <Card>
            <CardContent className="space-y-3 py-14 text-center">
              <Building2 className="text-muted-foreground mx-auto h-8 w-8" aria-hidden="true" />
              <p className="text-base font-semibold">No matching cinema branches</p>
              <p className="text-muted-foreground text-sm">
                {branches.length === 0
                  ? 'No active cinema branches are available right now.'
                  : 'Try clearing your search or city filter.'}
              </p>
              {search || selectedCity ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSearch('');
                    setSelectedCity('');
                  }}
                >
                  Clear Filters
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((branch) => {
              const isPreferred = branch.id === selectedBranchId;
              return (
                <Card key={branch.id} className="flex flex-col justify-between">
                  <CardContent className="flex h-full flex-col justify-between gap-4 pt-6">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h2 className="text-lg font-bold tracking-tight">{branch.name}</h2>
                          <p className="text-muted-foreground flex items-center gap-1 text-xs">
                            <MapPin className="text-primary h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {branch.area ? `${branch.area}, ` : ''}
                              {branch.city}, {branch.country}
                            </span>
                          </p>
                        </div>
                        <Badge variant="outline" className="font-mono text-[10px]">
                          {branch.code}
                        </Badge>
                      </div>

                      <p className="text-muted-foreground text-sm">{branch.address}</p>

                      <div className="text-muted-foreground space-y-1 text-xs">
                        <p className="flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            Hours: {branch.openingTime.slice(0, 5)} –{' '}
                            {branch.closingTime.slice(0, 5)} ({branch.timezone})
                          </span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Globe2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {branch.cinemaCount}{' '}
                            {branch.cinemaCount === 1 ? 'cinema hall' : 'cinema halls'} ·{' '}
                            {branch.screenCount} {branch.screenCount === 1 ? 'screen' : 'screens'} ·{' '}
                            {branch.currency}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 border-t pt-4">
                      <Button
                        type="button"
                        size="sm"
                        variant={isPreferred ? 'secondary' : 'outline'}
                        onClick={() =>
                          isPreferred ? clearSelectedBranch() : setSelectedBranchId(branch.id)
                        }
                      >
                        {isPreferred ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            Preferred
                          </>
                        ) : (
                          'Set Preferred'
                        )}
                      </Button>
                      <Button type="button" size="sm" className="flex-1" asChild>
                        <Link href={`/branches/${branch.slug}`}>
                          Showtimes & Halls
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </CustomerShell>
  );
}
