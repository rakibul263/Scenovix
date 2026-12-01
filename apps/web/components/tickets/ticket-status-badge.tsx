import type { TicketScanResultCode, TicketStatusValue } from '@scenovix/shared';

import { Badge } from '@/components/ui/badge';

const STATUS_STYLE_MAP: Record<TicketStatusValue, { label: string; className: string }> = {
  ISSUED: {
    label: 'Issued · Valid',
    className: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  },
  CHECKED_IN: {
    label: 'Checked In',
    className: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  },
  REFUNDED: {
    label: 'Refunded',
    className: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
  },
  EXPIRED: {
    label: 'Expired',
    className: 'border-zinc-500/40 bg-zinc-500/15 text-zinc-300',
  },
  VOIDED: {
    label: 'Voided',
    className: 'border-rose-500/40 bg-rose-500/15 text-rose-300',
  },
};

export function TicketStatusBadge({ status }: { status: TicketStatusValue }) {
  const cfg = STATUS_STYLE_MAP[status];
  return (
    <Badge variant="outline" className={cfg.className}>
      {cfg.label}
    </Badge>
  );
}

const SCAN_RESULT_STYLE_MAP: Record<TicketScanResultCode, { label: string; className: string }> = {
  VALID: {
    label: 'Entry Approved',
    className: 'border-emerald-500/50 bg-emerald-500/20 text-emerald-200',
  },
  ALREADY_CHECKED_IN: {
    label: 'Already Checked In',
    className: 'border-amber-500/50 bg-amber-500/20 text-amber-200',
  },
  CANCELLED: {
    label: 'Cancelled',
    className: 'border-rose-500/50 bg-rose-500/20 text-rose-200',
  },
  REFUNDED: {
    label: 'Refunded',
    className: 'border-rose-500/50 bg-rose-500/20 text-rose-200',
  },
  EXPIRED: {
    label: 'Expired',
    className: 'border-zinc-500/50 bg-zinc-500/20 text-zinc-200',
  },
  VOIDED: {
    label: 'Voided',
    className: 'border-rose-500/50 bg-rose-500/20 text-rose-200',
  },
  INVALID: {
    label: 'Invalid Credential',
    className: 'border-rose-500/50 bg-rose-500/20 text-rose-200',
  },
  WRONG_BRANCH: {
    label: 'Wrong Branch',
    className: 'border-rose-500/50 bg-rose-500/20 text-rose-200',
  },
  NOT_YET_VALID: {
    label: 'Too Early for Entry',
    className: 'border-amber-500/50 bg-amber-500/20 text-amber-200',
  },
  SHOWTIME_CLOSED: {
    label: 'Entry Window Closed',
    className: 'border-zinc-500/50 bg-zinc-500/20 text-zinc-200',
  },
};

export function ScanResultBadge({ code }: { code: TicketScanResultCode }) {
  const cfg = SCAN_RESULT_STYLE_MAP[code];
  return (
    <Badge variant="outline" className={cfg.className}>
      {cfg.label}
    </Badge>
  );
}
