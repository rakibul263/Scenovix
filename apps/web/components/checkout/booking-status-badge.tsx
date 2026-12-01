'use client';

import type { BookingStatusValue, PaymentStatusValue, RefundStatusValue } from '@scenovix/shared';

import { Badge } from '@/components/ui/badge';

const BOOKING_STATUS_CONFIG: Record<BookingStatusValue, { label: string; className: string }> = {
  PENDING: {
    label: 'Awaiting Payment',
    className: 'border-amber-500/45 bg-amber-950/40 text-amber-200',
  },
  CONFIRMED: {
    label: 'Confirmed',
    className: 'border-emerald-500/45 bg-emerald-950/45 text-emerald-200',
  },
  FAILED: {
    label: 'Payment Failed',
    className: 'border-destructive/45 bg-destructive/15 text-destructive-foreground',
  },
  EXPIRED: {
    label: 'Expired',
    className: 'border-zinc-700 bg-zinc-900/70 text-zinc-300',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'border-zinc-700 bg-zinc-900/70 text-zinc-300',
  },
  REFUND_PENDING: {
    label: 'Refund Pending',
    className: 'border-sky-500/45 bg-sky-950/40 text-sky-200',
  },
  PARTIALLY_REFUNDED: {
    label: 'Partially Refunded',
    className: 'border-sky-500/45 bg-sky-950/40 text-sky-200',
  },
  REFUNDED: {
    label: 'Refunded',
    className: 'border-sky-500/45 bg-sky-950/40 text-sky-200',
  },
};

export function BookingStatusBadge({ status }: { status: BookingStatusValue }) {
  const cfg = BOOKING_STATUS_CONFIG[status] ?? {
    label: status,
    className: 'border-border text-muted-foreground',
  };
  return (
    <Badge variant="outline" className={cfg.className}>
      {cfg.label}
    </Badge>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatusValue }) {
  const palette =
    status === 'PAID'
      ? 'border-emerald-500/45 bg-emerald-950/45 text-emerald-200'
      : status === 'FAILED' || status === 'CANCELLED' || status === 'EXPIRED'
        ? 'border-destructive/45 bg-destructive/15 text-destructive-foreground'
        : status === 'REFUNDED' || status === 'PARTIALLY_REFUNDED' || status === 'REFUND_PENDING'
          ? 'border-sky-500/45 bg-sky-950/40 text-sky-200'
          : 'border-amber-500/45 bg-amber-950/40 text-amber-200';

  return (
    <Badge variant="outline" className={palette}>
      {status.replace(/_/g, ' ')}
    </Badge>
  );
}

export function RefundStatusBadge({ status }: { status: RefundStatusValue }) {
  const palette =
    status === 'SUCCEEDED'
      ? 'border-emerald-500/45 bg-emerald-950/45 text-emerald-200'
      : status === 'FAILED' || status === 'CANCELLED'
        ? 'border-destructive/45 bg-destructive/15 text-destructive-foreground'
        : 'border-sky-500/45 bg-sky-950/40 text-sky-200';

  return (
    <Badge variant="outline" className={palette}>
      {status}
    </Badge>
  );
}
