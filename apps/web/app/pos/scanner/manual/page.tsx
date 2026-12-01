'use client';

import {
  PermissionCode,
  type PosTicketLookupItemDto,
  type PosTicketVerificationResultDto,
} from '@scenovix/shared';
import { ArrowLeft, Ban, CheckCircle2, Search, WifiOff } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { ScanResultBadge, TicketStatusBadge } from '@/components/tickets/ticket-status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { usePosTicketLookup, usePosTicketMutations } from '@/hooks/use-tickets';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';

export default function PosScannerManualPage() {
  const { user } = useAuth();
  const { isOnline } = useNetworkStatus();
  const branches = user?.assignedBranches ?? [];
  const [branchId, setBranchId] = useState<string>('');
  const effectiveBranchId = branchId || branches[0]?.branchId || undefined;

  const [queryInput, setQueryInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [resultBanner, setResultBanner] = useState<PosTicketVerificationResultDto | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [voidingTicket, setVoidingTicket] = useState<PosTicketLookupItemDto | null>(null);
  const [voidReason, setVoidReason] = useState('');

  const canVoid = user?.permissions.includes(PermissionCode.TicketVoid) ?? false;
  const lookupQuery = usePosTicketLookup({
    query: activeSearch,
    branchId: effectiveBranchId,
  });
  const { verifyManual, voidTicket } = usePosTicketMutations();

  const handleManualCheckIn = async (ticket: PosTicketLookupItemDto) => {
    setErrorMsg(null);
    try {
      const res = await verifyManual.mutateAsync({
        ticketId: ticket.id,
        branchId: effectiveBranchId,
        checkIn: true,
        deviceReference: 'web-pos-manual',
      });
      setResultBanner(res);
      void lookupQuery.refetch();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Manual check-in failed.');
    }
  };

  const handleConfirmVoid = async () => {
    if (!voidingTicket || voidReason.trim().length < 3) return;
    setErrorMsg(null);
    try {
      await voidTicket.mutateAsync({
        ticketId: voidingTicket.id,
        input: { reason: voidReason.trim() },
      });
      setVoidingTicket(null);
      setVoidReason('');
      void lookupQuery.refetch();
    } catch (err) {
      setErrorMsg(err instanceof ApiClientError ? err.message : 'Failed to void ticket.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Button type="button" variant="ghost" size="xs" asChild className="mb-1">
            <Link href="/pos/scanner">
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Camera Scanner
            </Link>
          </Button>
          <h1 className="text-2xl font-bold text-white">Manual Ticket Verification &amp; Lookup</h1>
          <p className="text-sm text-zinc-400">
            Search branch tickets by Ticket Number, Booking Reference, Seat, or Guest Name when a
            guest camera/printout fails.
          </p>
        </div>
      </div>

      {!isOnline ? (
        <div
          role="alert"
          className="flex items-center gap-3 rounded-xl border border-rose-500/50 bg-rose-950/40 px-4 py-3 text-sm text-rose-100"
        >
          <WifiOff className="h-5 w-5 text-rose-400" />
          <span>Offline: live check-in and void actions are disabled until reconnected.</span>
        </div>
      ) : null}

      <Card className="border-zinc-800 bg-zinc-900/70">
        <CardContent className="p-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setActiveSearch(queryInput.trim());
            }}
            className="grid gap-3 sm:grid-cols-[1fr_auto_auto]"
          >
            <div className="space-y-1">
              <Label htmlFor="manual-ticket-search">Search Query</Label>
              <Input
                id="manual-ticket-search"
                value={queryInput}
                onChange={(e) => setQueryInput(e.target.value)}
                placeholder="Ticket TCK-..., Booking SCX-..., Seat A1, or Guest"
                className="bg-zinc-950"
              />
            </div>

            {branches.length > 0 ? (
              <div className="space-y-1">
                <Label htmlFor="manual-branch">Branch</Label>
                <select
                  id="manual-branch"
                  value={effectiveBranchId ?? ''}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="flex h-10 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
                >
                  {branches.map((b) => (
                    <option key={b.branchId} value={b.branchId}>
                      {b.branchCode} — {b.branchName}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="flex items-end">
              <Button type="submit" disabled={queryInput.trim().length < 2}>
                <Search className="h-4 w-4" aria-hidden="true" />
                Search Branch Tickets
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/40 p-3 text-sm text-rose-200"
        >
          {errorMsg}
        </div>
      ) : null}

      {resultBanner ? (
        <Card
          className={
            resultBanner.valid
              ? 'border-emerald-500/50 bg-emerald-950/35'
              : 'border-amber-500/50 bg-amber-950/35'
          }
        >
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
            <div className="flex items-center gap-3">
              <ScanResultBadge code={resultBanner.resultCode} />
              <span className="text-sm font-medium text-white">
                {resultBanner.ticketNumber} · Seat {resultBanner.seatLabel}: {resultBanner.message}
              </span>
            </div>
          </CardContent>
        </Card>
      ) : null}

      {voidingTicket ? (
        <Card className="border-rose-500/50 bg-rose-950/25">
          <CardHeader>
            <CardTitle className="text-base text-white">
              Void Ticket {voidingTicket.ticketNumber} (Seat {voidingTicket.seatLabel})
            </CardTitle>
            <CardDescription className="text-xs text-rose-200/80">
              Voiding immediately revokes the QR credential and marks the ticket unusable for entry.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <Input
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              placeholder="Enter reason for voiding this ticket..."
              className="bg-zinc-950"
            />
            <div className="flex gap-2">
              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={voidTicket.isPending || voidReason.trim().length < 3 || !isOnline}
                onClick={() => void handleConfirmVoid()}
              >
                Confirm Void Ticket
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setVoidingTicket(null);
                  setVoidReason('');
                }}
              >
                Cancel
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <div className="space-y-3">
        {lookupQuery.data?.map((ticket) => (
          <Card key={ticket.id} className="border-zinc-800 bg-zinc-900/70">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-amber-400">
                    {ticket.ticketNumber}
                  </span>
                  <TicketStatusBadge status={ticket.status} />
                  <span className="font-mono text-xs text-zinc-400">
                    {ticket.bookingReference} · Seat {ticket.seatLabel} ({ticket.seatCategory})
                  </span>
                </div>
                <p className="text-sm font-semibold text-white">
                  {ticket.movieTitle} — {ticket.cinemaName} ({ticket.screenName})
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!isOnline || verifyManual.isPending || ticket.status !== 'ISSUED'}
                  onClick={() => void handleManualCheckIn(ticket)}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Verify &amp; Check In
                </Button>
                {canVoid && ticket.status === 'ISSUED' ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={!isOnline}
                    onClick={() => setVoidingTicket(ticket)}
                  >
                    <Ban className="h-4 w-4" aria-hidden="true" />
                    Void
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
