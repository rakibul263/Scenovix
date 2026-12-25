'use client';

import { type CustomerSeatVisualState, formatMoney } from '@scenovix/shared';
import { Accessibility, Ban, Check, Clock, Lock } from 'lucide-react';

export function SeatCategoryBadge({
  name,
  colorHex,
  price,
  currency,
}: {
  name: string;
  colorHex: string;
  price?: string;
  currency?: string;
}) {
  return (
    <span className="border-border/80 bg-card/80 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs">
      <span
        className="border-border/80 h-2.5 w-2.5 shrink-0 rounded-xs border"
        style={{ backgroundColor: colorHex }}
        aria-hidden="true"
      />
      <span className="font-medium">{name}</span>
      {price ? (
        <span className="text-muted-foreground font-mono text-[11px] tabular-nums">
          · {formatMoney(price, currency)}
        </span>
      ) : null}
    </span>
  );
}

const STATUS_LEGEND_ITEMS: Array<{
  state: CustomerSeatVisualState;
  label: string;
  description: string;
  swatchClass: string;
  icon: 'available' | 'selected' | 'my-hold' | 'other-hold' | 'sold' | 'blocked';
}> = [
  {
    state: 'AVAILABLE',
    label: 'Available',
    description: 'Selectable seat',
    swatchClass: 'border-zinc-500 bg-zinc-900',
    icon: 'available',
  },
  {
    state: 'SELECTED',
    label: 'Selected',
    description: 'Selected by you',
    swatchClass: 'border-rose-400 bg-rose-600 text-white',
    icon: 'selected',
  },
  {
    state: 'HELD_BY_CURRENT_CUSTOMER',
    label: 'Your Hold',
    description: 'Temporarily reserved for you',
    swatchClass: 'border-emerald-400 bg-emerald-600 text-white',
    icon: 'my-hold',
  },
  {
    state: 'HELD_BY_OTHER_CUSTOMER',
    label: 'Held',
    description: 'Held by another guest',
    swatchClass: 'border-amber-400/70 bg-amber-950/70 text-amber-300',
    icon: 'other-hold',
  },
  {
    state: 'SOLD',
    label: 'Sold',
    description: 'Already purchased',
    swatchClass: 'border-zinc-700 bg-zinc-800/70 text-zinc-500',
    icon: 'sold',
  },
  {
    state: 'BLOCKED',
    label: 'Blocked / Unavailable',
    description: 'Not open for booking',
    swatchClass: 'border-dashed border-zinc-600 bg-zinc-950 text-zinc-500',
    icon: 'blocked',
  },
];

export function SeatLegend({
  categories,
}: {
  categories: Array<{
    id: string;
    code: string;
    name: string;
    colorHex: string;
    isSellable: boolean;
  }>;
}) {
  return (
    <div
      aria-label="Seat status and category legend"
      className="border-border/80 bg-card/70 space-y-3 border-t px-4 py-3 text-xs"
    >
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        {STATUS_LEGEND_ITEMS.map((item) => (
          <div key={item.state} className="flex items-center gap-2" title={item.description}>
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${item.swatchClass}`}
              aria-hidden="true"
            >
              {item.icon === 'selected' ? <Check className="h-3 w-3" /> : null}
              {item.icon === 'my-hold' ? <Lock className="h-2.5 w-2.5" /> : null}
              {item.icon === 'other-hold' ? <Clock className="h-2.5 w-2.5" /> : null}
              {item.icon === 'sold' ? <span className="h-0.5 w-3 -rotate-45 bg-zinc-500" /> : null}
              {item.icon === 'blocked' ? <Ban className="h-2.5 w-2.5" /> : null}
            </span>
            <span className="font-medium">{item.label}</span>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <span
            className="flex h-5 w-5 shrink-0 items-center justify-center rounded border border-sky-400/70 bg-sky-950/60 text-sky-300"
            aria-hidden="true"
          >
            <Accessibility className="h-3 w-3" />
          </span>
          <span className="font-medium">Accessible</span>
        </div>
      </div>

      {categories.length > 0 ? (
        <div className="border-border/60 flex flex-wrap items-center gap-2 border-t pt-2.5">
          <span className="text-muted-foreground mr-1 text-[11px] font-medium tracking-wider uppercase">
            Categories:
          </span>
          {categories
            .filter((c) => c.isSellable)
            .map((cat) => (
              <SeatCategoryBadge key={cat.id} name={cat.name} colorHex={cat.colorHex} />
            ))}
        </div>
      ) : null}
    </div>
  );
}
