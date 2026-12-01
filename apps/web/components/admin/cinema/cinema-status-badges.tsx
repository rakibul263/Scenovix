'use client';

import type { CinemaStatusValue, ScreenStatusValue, ScreenTypeValue } from '@scenovix/shared';

import { Badge } from '@/components/ui/badge';

export function CinemaStatusBadge({ status }: { status: CinemaStatusValue }) {
  switch (status) {
    case 'ACTIVE':
      return (
        <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-300">Active</Badge>
      );
    case 'INACTIVE':
      return <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-300">Inactive</Badge>;
    case 'MAINTENANCE':
      return <Badge className="border-sky-500/30 bg-sky-500/15 text-sky-300">Maintenance</Badge>;
    case 'ARCHIVED':
      return <Badge className="border-zinc-500/30 bg-zinc-500/15 text-zinc-300">Archived</Badge>;
  }
}

export function ScreenStatusBadge({ status }: { status: ScreenStatusValue }) {
  switch (status) {
    case 'ACTIVE':
      return (
        <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-300">Active</Badge>
      );
    case 'INACTIVE':
      return <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-300">Inactive</Badge>;
    case 'MAINTENANCE':
      return <Badge className="border-sky-500/30 bg-sky-500/15 text-sky-300">Maintenance</Badge>;
  }
}

export function formatScreenTypeLabel(type: ScreenTypeValue, customLabel?: string | null): string {
  if (type === 'CUSTOM' && customLabel?.trim()) {
    return customLabel.trim();
  }
  switch (type) {
    case 'STANDARD_2D':
      return 'Standard 2D';
    case 'DIGITAL_3D':
      return '3D Digital';
    case 'IMAX':
      return 'IMAX';
    case 'DOLBY_ATMOS':
      return 'Dolby Atmos';
    case 'VIP_LOUNGE':
      return 'VIP Lounge';
    case 'FOUR_DX':
      return '4DX';
    case 'PREMIUM':
      return 'Premium';
    case 'CUSTOM':
      return 'Custom';
  }
}
