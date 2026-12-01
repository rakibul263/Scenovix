'use client';

import type { TicketScanResultCode } from '@scenovix/shared';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';

import { ScanResultBadge } from '@/components/tickets/ticket-status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { usePosTicketScanLogs } from '@/hooks/use-tickets';
import { useAuth } from '@/providers/auth-provider';

const RESULT_FILTERS: Array<{ label: string; value: TicketScanResultCode | '' }> = [
  { label: 'All Outcomes', value: '' },
  { label: 'Valid (Approved)', value: 'VALID' },
  { label: 'Already Checked In', value: 'ALREADY_CHECKED_IN' },
  { label: 'Wrong Branch', value: 'WRONG_BRANCH' },
  { label: 'Invalid', value: 'INVALID' },
  { label: 'Cancelled / Refunded', value: 'REFUNDED' },
];

export default function PosScannerHistoryPage() {
  const { user } = useAuth();
  const branches = user?.assignedBranches ?? [];
  const [branchId, setBranchId] = useState<string>('');
  const effectiveBranchId = branchId || branches[0]?.branchId || undefined;
  const [resultFilter, setResultFilter] = useState<string>('');
  const [page, setPage] = useState(1);

  const logsQuery = usePosTicketScanLogs({
    branchId: effectiveBranchId,
    resultCode: resultFilter || undefined,
    page,
    limit: 20,
  });

  const items = logsQuery.data?.items ?? [];
  const total = logsQuery.data?.meta?.totalItems ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <Button type="button" variant="ghost" size="xs" asChild className="mb-1">
          <Link href="/pos/scanner">
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Camera Scanner
          </Link>
        </Button>
        <h1 className="text-2xl font-bold text-white">Entry Verification Audit Trail</h1>
        <p className="text-sm text-zinc-400">
          Branch-scoped scan logs recording every approved and rejected ticket verification attempt.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {branches.length > 0 ? (
          <select
            aria-label="Select branch"
            value={effectiveBranchId ?? ''}
            onChange={(e) => {
              setBranchId(e.target.value);
              setPage(1);
            }}
            className="flex h-9 rounded-md border border-zinc-700 bg-zinc-950 px-3 text-xs text-white"
          >
            {branches.map((b) => (
              <option key={b.branchId} value={b.branchId}>
                {b.branchCode} — {b.branchName}
              </option>
            ))}
          </select>
        ) : null}

        <div className="flex flex-wrap gap-1.5">
          {RESULT_FILTERS.map((opt) => (
            <Button
              key={opt.label}
              type="button"
              size="xs"
              variant={resultFilter === opt.value ? 'default' : 'outline'}
              onClick={() => {
                setResultFilter(opt.value);
                setPage(1);
              }}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      <Card className="border-zinc-800 bg-zinc-900/70">
        <CardContent className="p-0">
          {logsQuery.isLoading ? (
            <div className="p-8 text-center text-xs text-zinc-400">Loading scan history...</div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-400">
              No ticket verification scans recorded yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-zinc-800 bg-zinc-950/60 text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Outcome</th>
                    <th className="px-4 py-3">Ticket / Seat</th>
                    <th className="px-4 py-3">Method</th>
                    <th className="px-4 py-3">Staff / Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70 text-zinc-200">
                  {items.map((log) => (
                    <tr key={log.id}>
                      <td className="px-4 py-3 font-mono text-zinc-400">
                        {new Date(log.scannedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-3">
                        <ScanResultBadge code={log.resultCode} />
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-mono font-semibold text-amber-400">
                          {log.ticketNumber ?? 'Unmatched'}
                        </div>
                        <div className="text-zinc-400">
                          {log.bookingReference
                            ? `${log.bookingReference} · Seat ${log.seatLabel}`
                            : ''}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono">{log.verificationMethod}</td>
                      <td className="px-4 py-3">
                        <div>{log.scannedByName ?? 'Branch Staff'}</div>
                        {log.failureReason ? (
                          <div className="text-[11px] text-zinc-400">{log.failureReason}</div>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {total > 20 ? (
        <div className="flex items-center justify-between text-xs text-zinc-400">
          <span>Showing page {page}</span>
          <div className="flex gap-2">
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={page * 20 >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
