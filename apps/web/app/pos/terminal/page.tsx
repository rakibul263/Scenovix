'use client';

import { PermissionCode } from '@scenovix/shared';
import { Monitor, PlusCircle } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { usePosMutations, usePosTerminals } from '@/hooks/use-pos';
import { useAuth } from '@/providers/auth-provider';

export default function PosTerminalPage() {
  const { user } = useAuth();
  const { data, isLoading } = usePosTerminals();
  const { createTerminal, updateTerminal } = usePosMutations();

  const [terminalCode, setTerminalCode] = useState('');
  const [name, setName] = useState('');
  const [paperWidth, setPaperWidth] = useState<'80mm' | '58mm' | 'A4'>('80mm');
  const [footerNote, setFooterNote] = useState('Thank you for visiting Scenovix.');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canManage = user?.permissions.includes(PermissionCode.PosTerminalsManage) ?? false;

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    try {
      await createTerminal.mutateAsync({
        terminalCode: terminalCode.trim().toUpperCase(),
        name: name.trim(),
        paperWidth,
        footerNote: footerNote.trim(),
      });
      setTerminalCode('');
      setName('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create POS terminal.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-bold text-white">
          <Monitor className="h-5 w-5 text-rose-400" />
          Branch POS Terminals
        </h1>
        <p className="text-sm text-zinc-400">
          Manage registered counter terminals, active shift locks, and thermal receipt formats.
        </p>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-sm text-rose-200">
          {errorMsg}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {isLoading ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 text-sm text-zinc-400">
              Loading branch terminals...
            </div>
          ) : !data || data.terminals.length === 0 ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 text-sm text-zinc-400">
              No POS terminals configured for this branch yet.
            </div>
          ) : (
            data.terminals.map((term) => (
              <div
                key={term.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-white">
                      {term.terminalCode}
                    </span>
                    <span className="text-sm font-medium text-zinc-200">{term.name}</span>
                    <Badge
                      className={
                        term.isActive
                          ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                          : 'border-zinc-700 bg-zinc-800 text-zinc-400'
                      }
                    >
                      {term.isActive ? 'Active' : 'Disabled'}
                    </Badge>
                  </div>
                  <p className="text-xs text-zinc-400">
                    Paper Width: {term.printerConfig?.paperWidth ?? '80mm'} ·{' '}
                    {term.activeShift
                      ? `Open shift by ${term.activeShift.employeeName}`
                      : 'Vacant (Ready for shift)'}
                  </p>
                </div>

                {canManage && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      updateTerminal.mutate({
                        terminalId: term.id,
                        input: { isActive: !term.isActive },
                      })
                    }
                    disabled={updateTerminal.isPending}
                  >
                    {term.isActive ? 'Disable Terminal' : 'Enable Terminal'}
                  </Button>
                )}
              </div>
            ))
          )}
        </div>

        {canManage && (
          <form
            onSubmit={handleCreate}
            className="space-y-4 rounded-xl border border-zinc-800 bg-zinc-900/60 p-5"
          >
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              <PlusCircle className="h-4 w-4 text-rose-400" />
              Register Counter Terminal
            </h2>
            <div className="space-y-1.5">
              <Label htmlFor="term-code">Terminal Code</Label>
              <Input
                id="term-code"
                value={terminalCode}
                onChange={(e) => setTerminalCode(e.target.value)}
                placeholder="POS-01-C"
                required
                className="bg-zinc-950 font-mono"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="term-name">Counter Label</Label>
              <Input
                id="term-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Express Lobby Counter 3"
                required
                className="bg-zinc-950"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="term-paper">Default Receipt Paper</Label>
              <select
                id="term-paper"
                value={paperWidth}
                onChange={(e) => setPaperWidth(e.target.value as '80mm' | '58mm' | 'A4')}
                className="flex h-10 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
              >
                <option value="80mm">80mm Thermal Roll</option>
                <option value="58mm">58mm Compact Thermal</option>
                <option value="A4">A4 Full Page</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="term-footer">Receipt Footer Message</Label>
              <Input
                id="term-footer"
                value={footerNote}
                onChange={(e) => setFooterNote(e.target.value)}
                className="bg-zinc-950"
              />
            </div>
            <Button type="submit" className="w-full" disabled={createTerminal.isPending}>
              {createTerminal.isPending ? 'Saving...' : 'Create Terminal'}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
