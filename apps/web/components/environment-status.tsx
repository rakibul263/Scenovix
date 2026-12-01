'use client';

import { APP_NAME, APP_TAGLINE } from '@scenovix/shared';
import { type BaseUiProps, SCENOVIX_UI_VERSION } from '@scenovix/ui';
import { motion } from 'framer-motion';
import { CheckCircle2, Film } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export function EnvironmentStatus({ className }: BaseUiProps) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className={cn(
        'border-border/80 bg-card/90 relative w-full max-w-lg rounded-2xl border p-8 shadow-2xl backdrop-blur-sm sm:p-10',
        className,
      )}
      aria-label="Scenovix environment status"
    >
      <div className="flex items-center justify-between gap-4">
        <div className="border-primary/30 bg-primary/10 text-primary flex h-11 w-11 items-center justify-center rounded-xl border">
          <Film className="h-5 w-5" aria-hidden="true" />
        </div>
        <Badge
          variant="secondary"
          className="border-border text-muted-foreground px-3 py-1 font-mono text-xs"
        >
          Phase 1 · v{SCENOVIX_UI_VERSION}
        </Badge>
      </div>

      <div className="mt-7 space-y-2">
        <h1 className="text-foreground text-3xl font-bold tracking-[0.2em] uppercase sm:text-4xl">
          {APP_NAME.toUpperCase()}
        </h1>
        <p className="text-muted-foreground text-base font-medium sm:text-lg">{APP_TAGLINE}</p>
      </div>

      <div className="mt-8 flex items-center gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-emerald-300">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
        <span className="text-sm font-medium tracking-wide">Development Environment Ready</span>
      </div>
    </motion.section>
  );
}
