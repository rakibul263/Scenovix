import type {
  BookingStatusValue,
  CashierShiftStatusValue,
  PaymentStatusValue,
  ReconciliationStatusValue,
  ShiftApprovalStatusValue,
} from '@scenovix/shared';

import { Badge } from '@/components/ui/badge';

export function ShiftStatusBadge({ status }: { status: CashierShiftStatusValue }) {
  switch (status) {
    case 'OPEN':
      return (
        <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-300">Open</Badge>
      );
    case 'RECONCILED':
      return <Badge className="border-sky-500/30 bg-sky-500/15 text-sky-300">Reconciled</Badge>;
    case 'DISCREPANCY':
      return <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-300">Variance</Badge>;
    default:
      return <Badge className="border-zinc-600 bg-zinc-700/40 text-zinc-300">Closed</Badge>;
  }
}

export function ApprovalStatusBadge({ status }: { status: ShiftApprovalStatusValue }) {
  switch (status) {
    case 'APPROVED':
      return (
        <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-300">Approved</Badge>
      );
    case 'PENDING_APPROVAL':
      return (
        <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-300">
          Pending Approval
        </Badge>
      );
    case 'REJECTED':
      return <Badge className="border-rose-500/30 bg-rose-500/15 text-rose-300">Rejected</Badge>;
    default:
      return <Badge className="border-zinc-700 bg-zinc-800 text-zinc-400">Auto-Balanced</Badge>;
  }
}

export function ReconciliationStatusBadge({ status }: { status: ReconciliationStatusValue }) {
  switch (status) {
    case 'BALANCED':
      return (
        <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-300">Balanced</Badge>
      );
    case 'OVER':
      return <Badge className="border-sky-500/30 bg-sky-500/15 text-sky-300">Cash Over</Badge>;
    case 'SHORT':
      return <Badge className="border-rose-500/30 bg-rose-500/15 text-rose-300">Cash Short</Badge>;
    default:
      return <Badge className="border-zinc-600 bg-zinc-700/40 text-zinc-200">{status}</Badge>;
  }
}

export function PosBookingStatusBadge({ status }: { status: BookingStatusValue }) {
  switch (status) {
    case 'CONFIRMED':
      return (
        <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-300">
          Confirmed
        </Badge>
      );
    case 'PENDING':
      return (
        <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-300">
          Pending Payment
        </Badge>
      );
    case 'REFUNDED':
      return (
        <Badge className="border-purple-500/30 bg-purple-500/15 text-purple-300">Refunded</Badge>
      );
    case 'PARTIALLY_REFUNDED':
      return (
        <Badge className="border-purple-500/30 bg-purple-500/15 text-purple-300">
          Partially Refunded
        </Badge>
      );
    case 'CANCELLED':
    case 'EXPIRED':
    case 'FAILED':
      return <Badge className="border-rose-500/30 bg-rose-500/15 text-rose-300">{status}</Badge>;
    default:
      return <Badge className="border-zinc-600 bg-zinc-700/40 text-zinc-300">{status}</Badge>;
  }
}

export function PosPaymentStatusBadge({ status }: { status: PaymentStatusValue }) {
  switch (status) {
    case 'PAID':
      return (
        <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-300">Paid</Badge>
      );
    case 'PENDING':
    case 'PROCESSING':
      return <Badge className="border-amber-500/30 bg-amber-500/15 text-amber-300">{status}</Badge>;
    case 'REFUNDED':
    case 'PARTIALLY_REFUNDED':
      return (
        <Badge className="border-purple-500/30 bg-purple-500/15 text-purple-300">{status}</Badge>
      );
    default:
      return <Badge className="border-rose-500/30 bg-rose-500/15 text-rose-300">{status}</Badge>;
  }
}
