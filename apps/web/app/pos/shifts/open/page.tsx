'use client';

import { ArrowLeft, Monitor } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type FormEvent, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePosActiveShift, usePosMutations, usePosTerminals } from '@/hooks/use-pos';

export default function PosOpenShiftPage() {
  const router = useRouter();
  const activeQuery = usePosActiveShift();
  const terminalsQuery = usePosTerminals();
  const { openShift } = usePosMutations();

  const [terminalId, setTerminalId] = useState('');
  const [openingCashBalance, setOpeningCashBalance] = useState('100.00');
  const [openingNotes, setOpeningNotes] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const availableTerminals = (terminalsQuery.data?.terminals ?? []).filter(
    (t) => t.isActive && (!t.activeShift || t.allowConcurrentShifts),
  );
  const effectiveTerminalId = terminalId || availableTerminals[0]?.id || '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!effectiveTerminalId) return;
    setErrorMessage(null);
    try {
      const opened = await openShift.mutateAsync({
        terminalId: effectiveTerminalId,
        openingCashBalance: openingCashBalance.trim(),
        ...(openingNotes.trim() ? { openingNotes: openingNotes.trim() } : {}),
      });
      router.replace(`/pos/shifts/${opened.id}`);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to open cashier shift.');
    }
  };

  if (activeQuery.data?.shift) {
    return (
      <div className="mx-auto max-w-xl space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-6">
        <h1 className="text-xl font-bold text-white">Active Shift Already Open</h1>
        <p className="text-sm text-zinc-400">
          You already have an active shift on {activeQuery.data.shift.terminalCode}.
        </p>
        <div className="flex gap-3">
          <Button asChild>
            <Link href={`/pos/shifts/${activeQuery.data.shift.id}`}>Go to Active Shift</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/pos/sales/new">Start Selling</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <Link
          href="/pos/shifts"
          className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Shifts
        </Link>
        <h1 className="mt-2 text-2xl font-bold text-white">Open Cashier Shift</h1>
        <p className="text-sm text-zinc-400">
          Select an active counter terminal in your branch and declare your starting drawer cash
          float.
        </p>
      </div>

      {errorMessage && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
          {errorMessage}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-6"
      >
        <div className="space-y-1.5">
          <Label htmlFor="shift-terminal">POS Terminal</Label>
          <select
            id="shift-terminal"
            value={effectiveTerminalId}
            onChange={(e) => setTerminalId(e.target.value)}
            required
            className="flex h-10 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
          >
            {availableTerminals.length === 0 ? (
              <option value="">No vacant active terminals available</option>
            ) : (
              availableTerminals.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.terminalCode} — {t.name}
                </option>
              ))
            )}
          </select>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="opening-cash-float">Opening Cash Balance</Label>
          <Input
            id="opening-cash-float"
            value={openingCashBalance}
            onChange={(e) => setOpeningCashBalance(e.target.value)}
            placeholder="100.00"
            required
            className="bg-zinc-950 font-mono"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="opening-notes">Opening Notes (optional)</Label>
          <Input
            id="opening-notes"
            value={openingNotes}
            onChange={(e) => setOpeningNotes(e.target.value)}
            placeholder="Counted drawer bills and coin trays"
            className="bg-zinc-950"
          />
        </div>

        <Button
          type="submit"
          className="w-full gap-2"
          disabled={!effectiveTerminalId || openShift.isPending}
        >
          <Monitor className="h-4 w-4" />
          {openShift.isPending ? 'Opening Shift...' : 'Open Cashier Shift'}
        </Button>
      </form>
    </div>
  );
}
