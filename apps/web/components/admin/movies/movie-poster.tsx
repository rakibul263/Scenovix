'use client';

import { Film } from 'lucide-react';
import { useState } from 'react';

import { publicEnv } from '@/lib/env';
import { cn } from '@/lib/utils';

export function resolveMovieMediaUrl(src?: string | null): string | null {
  if (!src || !src.trim()) {
    return null;
  }
  const trimmed = src.trim();
  if (trimmed.startsWith('/api/')) {
    try {
      const apiOrigin = new URL(publicEnv.NEXT_PUBLIC_API_URL).origin;
      return `${apiOrigin}${trimmed}`;
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export function MoviePoster({
  src,
  alt,
  className,
}: {
  src?: string | null;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const resolved = resolveMovieMediaUrl(src);

  if (!resolved || failed) {
    return (
      <div
        className={cn(
          'border-border/70 bg-muted/40 text-muted-foreground flex aspect-[2/3] flex-col items-center justify-center rounded-lg border p-2 text-center',
          className,
        )}
      >
        <Film className="mb-1 h-5 w-5 opacity-70" />
        <span className="line-clamp-2 text-[10px] font-medium">No Poster</span>
      </div>
    );
  }

  return (
    <div className={cn('bg-muted/30 overflow-hidden rounded-lg border', className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={resolved}
        alt={alt}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-full w-full object-cover"
      />
    </div>
  );
}
