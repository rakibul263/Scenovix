'use client';

import { Clapperboard, MapPin } from 'lucide-react';
import Link from 'next/link';

import { useBranchPreference } from '@/providers/branch-preference-provider';

export function PublicFooter() {
  const { branches } = useBranchPreference();

  return (
    <footer className="border-border/80 bg-card/50 mt-auto border-t">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-3">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="bg-primary text-primary-foreground flex h-8 w-8 items-center justify-center rounded-lg">
                <Clapperboard className="h-4 w-4" aria-hidden="true" />
              </div>
              <span className="text-base font-bold tracking-tight">Scenovix</span>
            </Link>
            <p className="text-muted-foreground text-sm leading-relaxed">
              Multi-branch cinema discovery and online ticket reservation platform built around real
              local showtimes and curated theatre formats.
            </p>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold tracking-wide uppercase">Explore</h2>
            <ul className="text-muted-foreground space-y-2 text-sm">
              <li>
                <Link href="/movies" className="hover:text-foreground transition-colors">
                  All Movies
                </Link>
              </li>
              <li>
                <Link href="/now-showing" className="hover:text-foreground transition-colors">
                  Now Showing
                </Link>
              </li>
              <li>
                <Link href="/coming-soon" className="hover:text-foreground transition-colors">
                  Coming Soon
                </Link>
              </li>
              <li>
                <Link href="/branches" className="hover:text-foreground transition-colors">
                  Cinema Branches
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold tracking-wide uppercase">Cinema Locations</h2>
            {branches.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Active cinema branches appear here once published.
              </p>
            ) : (
              <ul className="text-muted-foreground space-y-2 text-sm">
                {branches.slice(0, 4).map((branch) => (
                  <li key={branch.id}>
                    <Link
                      href={`/branches/${branch.slug}`}
                      className="hover:text-foreground inline-flex items-center gap-1.5 transition-colors"
                    >
                      <MapPin className="text-primary h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {branch.name} · {branch.city}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-3">
            <h2 className="text-sm font-semibold tracking-wide uppercase">Account & Portals</h2>
            <ul className="text-muted-foreground space-y-2 text-sm">
              <li>
                <Link href="/login" className="hover:text-foreground transition-colors">
                  Customer Sign In
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-foreground transition-colors">
                  Create Account
                </Link>
              </li>
              <li>
                <Link href="/account" className="hover:text-foreground transition-colors">
                  Customer Account
                </Link>
              </li>
              <li>
                <Link href="/employee/login" className="hover:text-foreground transition-colors">
                  Employee Portal
                </Link>
              </li>
              <li>
                <Link href="/admin/login" className="hover:text-foreground transition-colors">
                  Admin Control Center
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-border/70 text-muted-foreground mt-10 flex flex-col gap-3 border-t pt-6 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>
            © {new Date().getFullYear()} Scenovix Cinema Platform. Times reflect each cinema
            branch&apos;s local timezone.
          </p>
          <p>Guest inquiries handled through official cinema branch box offices.</p>
        </div>
      </div>
    </footer>
  );
}
