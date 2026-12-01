'use client';

import { PermissionCode, type ReceiptPaperWidth } from '@scenovix/shared';
import { Settings } from 'lucide-react';
import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePosMutations, usePosTerminals } from '@/hooks/use-pos';
import { useBranchEntryPolicy, usePosTicketMutations } from '@/hooks/use-tickets';
import { useAuth } from '@/providers/auth-provider';

export default function PosSettingsPage() {
  const { user } = useAuth();
  const { data } = usePosTerminals();
  const { updateTerminal } = usePosMutations();
  const { updateEntryPolicy } = usePosTicketMutations();

  const [selectedTerminalId, setSelectedTerminalId] = useState('');
  const [paperWidth, setPaperWidth] = useState<ReceiptPaperWidth>('80mm');
  const [footerNote, setFooterNote] = useState('Thank you for visiting Scenovix.');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const canManage = user?.permissions.includes(PermissionCode.PosTerminalsManage) ?? false;
  const canManageEntryPolicy = user?.permissions.includes(PermissionCode.SettingsManage) ?? false;
  const terminals = data?.terminals ?? [];
  const effectiveTerminalId = selectedTerminalId || terminals[0]?.id || '';
  const activeBranchId =
    terminals.find((t) => t.id === effectiveTerminalId)?.branchId ||
    user?.assignedBranches?.[0]?.branchId ||
    '';

  const entryPolicyQuery = useBranchEntryPolicy(activeBranchId || undefined);
  const [entryOpenMinutesBefore, setEntryOpenMinutesBefore] = useState<string>('');
  const [entryCloseMinutesAfterStart, setEntryCloseMinutesAfterStart] = useState<string>('');
  const [entryInstructions, setEntryInstructions] = useState<string>('');

  const effectiveOpenMinutes =
    entryOpenMinutesBefore !== ''
      ? entryOpenMinutesBefore
      : String(entryPolicyQuery.data?.entryOpenMinutesBefore ?? 45);
  const effectiveCloseMinutes =
    entryCloseMinutesAfterStart !== ''
      ? entryCloseMinutesAfterStart
      : entryPolicyQuery.data?.entryCloseMinutesAfterStart !== null &&
          entryPolicyQuery.data?.entryCloseMinutesAfterStart !== undefined
        ? String(entryPolicyQuery.data.entryCloseMinutesAfterStart)
        : '';
  const effectiveInstructions =
    entryInstructions !== '' ? entryInstructions : (entryPolicyQuery.data?.entryInstructions ?? '');

  const handleSaveEntryPolicy = async () => {
    if (!activeBranchId) return;
    setSavedMsg(null);
    await updateEntryPolicy.mutateAsync({
      branchId: activeBranchId,
      input: {
        entryOpenMinutesBefore: Number(effectiveOpenMinutes) || 0,
        entryCloseMinutesAfterStart:
          effectiveCloseMinutes.trim() === '' ? null : Number(effectiveCloseMinutes),
        entryInstructions: effectiveInstructions.trim() || null,
      },
    });
    setSavedMsg('Saved branch cinema entry window policy.');
  };

  const handleSavePrinterDefaults = async () => {
    if (!effectiveTerminalId) return;
    setSavedMsg(null);
    await updateTerminal.mutateAsync({
      terminalId: effectiveTerminalId,
      input: {
        paperWidth,
        footerNote: footerNote.trim(),
      },
    });
    setSavedMsg('Saved terminal printer preferences to PostgreSQL.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
          <Settings className="h-5 w-5 text-rose-400" />
          POS Station & Printing Configuration
        </h1>
        <p className="text-sm text-zinc-400">
          Configure receipt format profiles and review counter operational safeguards.
        </p>
      </div>

      {savedMsg && (
        <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-sm text-emerald-200">
          {savedMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-base font-semibold text-white">Receipt Print Profile</h2>
          <p className="text-xs text-zinc-400">
            Scenovix POS prints via browser print stylesheets supporting 58mm, 80mm, and A4 paper
            widths cleanly without hidden hardware claims.
          </p>

          <div className="space-y-1.5">
            <Label htmlFor="settings-terminal">Target Terminal</Label>
            <select
              id="settings-terminal"
              value={effectiveTerminalId}
              onChange={(e) => setSelectedTerminalId(e.target.value)}
              className="flex h-10 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            >
              {terminals.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.terminalCode} — {t.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="settings-paper">Paper Width</Label>
            <select
              id="settings-paper"
              value={paperWidth}
              onChange={(e) => setPaperWidth(e.target.value as ReceiptPaperWidth)}
              className="flex h-10 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
            >
              <option value="80mm">80mm Thermal Standard</option>
              <option value="58mm">58mm Narrow Thermal</option>
              <option value="A4">A4 Full Page</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="settings-footer">Receipt Footer Text</Label>
            <Input
              id="settings-footer"
              value={footerNote}
              onChange={(e) => setFooterNote(e.target.value)}
              className="bg-zinc-950"
            />
          </div>

          {canManage ? (
            <Button
              type="button"
              onClick={handleSavePrinterDefaults}
              disabled={!effectiveTerminalId || updateTerminal.isPending}
            >
              {updateTerminal.isPending ? 'Saving...' : 'Save Terminal Printer Defaults'}
            </Button>
          ) : (
            <p className="text-xs text-zinc-500">
              Terminal configuration updates require manager permissions (`pos.terminals.manage`).
            </p>
          )}
        </div>

        <div className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5">
          <h2 className="text-base font-semibold text-white">Cinema Entry Window Policy</h2>
          <p className="text-xs text-zinc-400">
            Configure when QR tickets become valid before showtime start and optional entry cutoff
            minutes in branch local time.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="entry-open-mins">Doors Open (Minutes Before)</Label>
              <Input
                id="entry-open-mins"
                type="number"
                min={0}
                max={360}
                value={effectiveOpenMinutes}
                onChange={(e) => setEntryOpenMinutesBefore(e.target.value)}
                className="bg-zinc-950"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="entry-close-mins">Cutoff (Minutes After Start, optional)</Label>
              <Input
                id="entry-close-mins"
                type="number"
                min={0}
                max={360}
                placeholder="Showtime end"
                value={effectiveCloseMinutes}
                onChange={(e) => setEntryCloseMinutesAfterStart(e.target.value)}
                className="bg-zinc-950"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="entry-instructions">Guest Entry Instructions</Label>
            <Input
              id="entry-instructions"
              value={effectiveInstructions}
              onChange={(e) => setEntryInstructions(e.target.value)}
              placeholder="e.g., Doors open 45 minutes prior; bring valid photo ID for rated films."
              className="bg-zinc-950"
            />
          </div>

          {canManageEntryPolicy ? (
            <Button
              type="button"
              onClick={handleSaveEntryPolicy}
              disabled={!activeBranchId || updateEntryPolicy.isPending}
            >
              {updateEntryPolicy.isPending ? 'Saving...' : 'Save Entry Policy'}
            </Button>
          ) : (
            <p className="text-xs text-zinc-500">
              Entry window policy updates require settings permission (`settings.manage`).
            </p>
          )}
        </div>

        <div className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5 text-xs text-zinc-300 lg:col-span-2">
          <h2 className="text-base font-semibold text-white">Active POS Safeguards</h2>
          <ul className="list-disc space-y-2 pl-5">
            <li>
              <strong>Unified Seat Inventory:</strong> Counter holds and online holds share the
              exact same PostgreSQL row locks (`showtime_seats` + `seat_holds`).
            </li>
            <li>
              <strong>Strict Branch Scoping:</strong> All POS endpoints resolve and enforce active
              employee branch membership server-side.
            </li>
            <li>
              <strong>Shift Accountability:</strong> Cash sales and cash drawer refunds require an
              open cashier shift drawer with exact minor-unit math.
            </li>
            <li>
              <strong>Network Safety:</strong> Offline browsers immediately disable live inventory
              locks rather than faking offline ticket reservations.
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
