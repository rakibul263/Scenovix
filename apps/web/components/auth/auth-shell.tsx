'use client';

import { APP_NAME, APP_TAGLINE } from '@scenovix/shared';
import { Film } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface AuthShellProps {
  portalLabel: string;
  title: string;
  description: string;
  children: ReactNode;
}

export function AuthShell({ portalLabel, title, description, children }: AuthShellProps) {
  return (
    <main className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top,_rgba(225,29,72,0.14),_transparent_55%)]"
      />
      <div className="relative z-10 w-full max-w-md space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="text-foreground flex items-center gap-3 transition-opacity hover:opacity-90"
          >
            <div className="border-primary/30 bg-primary/10 text-primary flex h-10 w-10 items-center justify-center rounded-xl border">
              <Film className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-bold tracking-[0.18em] uppercase">{APP_NAME}</p>
              <p className="text-muted-foreground text-xs">{APP_TAGLINE}</p>
            </div>
          </Link>
          <Badge variant="secondary" className="border-border font-mono text-xs">
            {portalLabel}
          </Badge>
        </div>

        <Card className="border-border/80 bg-card/95 shadow-2xl backdrop-blur-sm">
          <CardHeader className="space-y-1.5">
            <CardTitle className="text-xl font-semibold tracking-tight">
              <h1>{title}</h1>
            </CardTitle>
            <CardDescription>{description}</CardDescription>
          </CardHeader>
          <CardContent>{children}</CardContent>
        </Card>
      </div>
    </main>
  );
}
