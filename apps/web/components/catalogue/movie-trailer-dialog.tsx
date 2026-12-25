'use client';

import { ExternalLink, PlayCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function resolveEmbedTrailerUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl);
    if (u.hostname.includes('youtube.com')) {
      const vid = u.searchParams.get('v');
      if (vid)
        return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?autoplay=1`;
      if (u.pathname.startsWith('/embed/')) return rawUrl;
    }
    if (u.hostname === 'youtu.be') {
      const vid = u.pathname.replace(/^\/+/, '');
      if (vid)
        return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(vid)}?autoplay=1`;
    }
    if (u.hostname.includes('vimeo.com')) {
      const vid = u.pathname.replace(/^\/+/, '');
      if (/^\d+$/.test(vid)) return `https://player.vimeo.com/video/${vid}?autoplay=1`;
    }
    return null;
  } catch {
    return null;
  }
}

export function MovieTrailerDialog({
  open,
  onOpenChange,
  title,
  trailerUrl,
}: {
  open: boolean;
  onOpenChange: (next: boolean) => void;
  title: string;
  trailerUrl: string;
}) {
  const embedUrl = resolveEmbedTrailerUrl(trailerUrl);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl p-4 sm:p-6">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            <PlayCircle className="text-primary h-4 w-4" aria-hidden="true" />
            <span>{title} — Official Trailer</span>
          </DialogTitle>
          <DialogDescription className="text-xs">
            Preview the official theatrical trailer before selecting your seats.
          </DialogDescription>
        </DialogHeader>

        {embedUrl ? (
          <div className="aspect-video w-full overflow-hidden rounded-lg border border-white/10 bg-black">
            <iframe
              src={embedUrl}
              title={`${title} Trailer`}
              className="h-full w-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </div>
        ) : (
          <div className="border-border/80 bg-muted/30 flex flex-col items-center gap-3 rounded-lg border px-6 py-12 text-center">
            <PlayCircle className="text-primary h-8 w-8" aria-hidden="true" />
            <p className="text-sm font-medium">External Trailer Stream</p>
            <p className="text-muted-foreground max-w-md text-xs">
              This trailer link opens directly on the publisher&apos;s video player.
            </p>
            <Button type="button" size="sm" asChild>
              <a href={trailerUrl} target="_blank" rel="noreferrer">
                Open Trailer Player
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
