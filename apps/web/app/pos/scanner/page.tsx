'use client';

import type { PosTicketVerificationResultDto } from '@scenovix/shared';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Search,
  Volume2,
  VolumeX,
  WifiOff,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useCallback, useState } from 'react';

import { CameraQrScanner } from '@/components/pos/camera-qr-scanner';
import { ScanResultBadge, TicketStatusBadge } from '@/components/tickets/ticket-status-badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useNetworkStatus } from '@/hooks/use-network-status';
import { usePosTicketMutations } from '@/hooks/use-tickets';
import { ApiClientError } from '@/lib/api-client';
import { useAuth } from '@/providers/auth-provider';

function playFeedbackTone(approved: boolean) {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = approved ? 880 : 240;
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (approved ? 0.16 : 0.32));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (approved ? 0.17 : 0.33));
  } catch {
    // Audio feedback is purely optional
  }
}

function formatInTz(iso: string | null, tz: string | null): string {
  if (!iso) return 'N/A';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: tz || 'UTC',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function PosScannerPage() {
  const { user } = useAuth();
  const { isOnline } = useNetworkStatus();
  const { verifyQr } = usePosTicketMutations();

  const branches = user?.assignedBranches ?? [];
  const [selectedBranchId, setSelectedBranchId] = useState<string>('');
  const effectiveBranchId = selectedBranchId || branches[0]?.branchId || undefined;

  const [manualPayload, setManualPayload] = useState('');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [checkInOnScan, setCheckInOnScan] = useState(true);
  const [latestResult, setLatestResult] = useState<PosTicketVerificationResultDto | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const submitQrPayload = useCallback(
    async (rawPayload: string) => {
      const trimmed = rawPayload.trim();
      if (!trimmed || !isOnline || verifyQr.isPending) {
        return;
      }

      setErrorBanner(null);
      try {
        const res = await verifyQr.mutateAsync({
          qrTokenOrUrl: trimmed,
          branchId: effectiveBranchId,
          checkIn: checkInOnScan,
          deviceReference: 'web-pos-scanner',
        });
        setLatestResult(res);
        setManualPayload('');
        if (soundEnabled) {
          playFeedbackTone(res.valid);
        }
      } catch (err) {
        const msg = err instanceof ApiClientError ? err.message : 'Unable to verify ticket QR.';
        setErrorBanner(msg);
        if (soundEnabled) {
          playFeedbackTone(false);
        }
      }
    },
    [checkInOnScan, effectiveBranchId, isOnline, soundEnabled, verifyQr],
  );

  const resultPanelStyle = !latestResult
    ? 'border-zinc-800 bg-zinc-900/60'
    : latestResult.valid
      ? 'border-emerald-500/50 bg-emerald-950/35'
      : latestResult.resultCode === 'ALREADY_CHECKED_IN' ||
          latestResult.resultCode === 'NOT_YET_VALID'
        ? 'border-amber-500/50 bg-amber-950/35'
        : 'border-rose-500/50 bg-rose-950/35';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-white">Cinema Entry QR Scanner</h1>
          <p className="text-sm text-zinc-400">
            Verify live single-use digital QR passes with atomic server-side check-in enforcement.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/pos/scanner/manual">
              <Search className="h-4 w-4" aria-hidden="true" />
              Manual Lookup
            </Link>
          </Button>
          <Button type="button" variant="outline" size="sm" asChild>
            <Link href="/pos/scanner/history">
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
              Scan History
            </Link>
          </Button>
        </div>
      </div>

      {!isOnline ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/50 bg-rose-950/40 px-4 py-3 text-sm text-rose-100"
        >
          <WifiOff className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
          <div>
            <p className="font-semibold">Scanner Offline — Check-In Blocked</p>
            <p className="text-xs text-rose-200/85">
              Live server verification is required to prevent duplicate ticket entry. Reconnect to
              resume scanning.
            </p>
          </div>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="border-zinc-800 bg-zinc-900/70">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base text-white">Camera &amp; Token Input</CardTitle>
                <CardDescription className="text-xs text-zinc-400">
                  Scan customer QR codes via webcam/tablet camera or paste raw verification link.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setSoundEnabled((v) => !v)}
              >
                {soundEnabled ? (
                  <Volume2 className="h-4 w-4 text-amber-400" aria-hidden="true" />
                ) : (
                  <VolumeX className="h-4 w-4 text-zinc-500" aria-hidden="true" />
                )}
                {soundEnabled ? 'Sound On' : 'Muted'}
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {branches.length > 0 ? (
              <div className="space-y-1.5">
                <Label htmlFor="scanner-branch">Active Entry Station Branch</Label>
                <select
                  id="scanner-branch"
                  value={effectiveBranchId ?? ''}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="flex h-10 w-full rounded-md border border-zinc-700 bg-zinc-950 px-3 text-sm text-white"
                >
                  {branches.map((b) => (
                    <option key={b.branchId} value={b.branchId}>
                      {b.branchCode} — {b.branchName}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <label className="flex items-center gap-2 text-xs text-zinc-300">
              <input
                type="checkbox"
                checked={checkInOnScan}
                onChange={(e) => setCheckInOnScan(e.target.checked)}
                className="h-4 w-4 accent-amber-500"
              />
              Check in immediately upon valid scan (atomic single-use)
            </label>

            <CameraQrScanner
              disabled={!isOnline}
              isProcessing={verifyQr.isPending}
              onDetected={(val) => void submitQrPayload(val)}
            />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitQrPayload(manualPayload);
              }}
              className="space-y-2 border-t border-zinc-800 pt-4"
            >
              <Label htmlFor="qr-token-input">Paste QR Token or Verification URL</Label>
              <div className="flex gap-2">
                <Input
                  id="qr-token-input"
                  value={manualPayload}
                  onChange={(e) => setManualPayload(e.target.value)}
                  placeholder="https://.../ticket/verify/<token> or raw token"
                  disabled={!isOnline || verifyQr.isPending}
                  className="bg-zinc-950 font-mono text-xs"
                />
                <Button
                  type="submit"
                  disabled={!isOnline || verifyQr.isPending || manualPayload.trim().length < 8}
                >
                  {verifyQr.isPending ? 'Verifying...' : 'Verify'}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className={`border transition-colors ${resultPanelStyle}`}>
          <CardHeader>
            <CardTitle className="text-base text-white">Verification Outcome</CardTitle>
            <CardDescription className="text-xs text-zinc-400">
              Server-verified entry status and atomic check-in log result.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4" aria-live="polite" aria-atomic="true">
            {errorBanner ? (
              <div
                role="alert"
                className="rounded-xl border border-rose-500/40 bg-rose-950/60 p-4 text-sm text-rose-100"
              >
                {errorBanner}
              </div>
            ) : null}

            {!latestResult ? (
              <div className="rounded-xl border border-dashed border-zinc-700 bg-zinc-950/40 p-10 text-center text-xs text-zinc-400">
                Awaiting first QR or manual ticket verification scan.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  {latestResult.valid ? (
                    <CheckCircle2 className="mt-0.5 h-8 w-8 shrink-0 text-emerald-400" />
                  ) : latestResult.resultCode === 'ALREADY_CHECKED_IN' ||
                    latestResult.resultCode === 'NOT_YET_VALID' ? (
                    <AlertTriangle className="mt-0.5 h-8 w-8 shrink-0 text-amber-400" />
                  ) : (
                    <XCircle className="mt-0.5 h-8 w-8 shrink-0 text-rose-400" />
                  )}
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <ScanResultBadge code={latestResult.resultCode} />
                      {latestResult.ticketStatus ? (
                        <TicketStatusBadge status={latestResult.ticketStatus} />
                      ) : null}
                    </div>
                    <p className="text-base font-semibold text-white">{latestResult.message}</p>
                  </div>
                </div>

                {latestResult.ticketNumber ? (
                  <div className="grid grid-cols-2 gap-3 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4 text-xs">
                    <div>
                      <p className="text-zinc-500 uppercase">Ticket Number</p>
                      <p className="mt-0.5 font-mono font-bold text-amber-400">
                        {latestResult.ticketNumber}
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500 uppercase">Booking Ref</p>
                      <p className="mt-0.5 font-mono text-zinc-200">
                        {latestResult.bookingReference}
                      </p>
                    </div>
                    <div className="col-span-2">
                      <p className="text-zinc-500 uppercase">Movie &amp; Auditorium</p>
                      <p className="mt-0.5 font-semibold text-white">
                        {latestResult.movieTitle} — {latestResult.cinemaName} (
                        {latestResult.screenName})
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500 uppercase">Seat</p>
                      <p className="mt-0.5 font-mono text-sm font-bold text-white">
                        {latestResult.seatLabel} ({latestResult.seatCategory})
                      </p>
                    </div>
                    <div>
                      <p className="text-zinc-500 uppercase">Showtime</p>
                      <p className="mt-0.5 font-mono text-zinc-200">
                        {formatInTz(latestResult.showtimeStart, latestResult.branchTimezone)}
                      </p>
                    </div>
                    {latestResult.checkedInAt ? (
                      <div className="col-span-2 border-t border-zinc-800 pt-2 text-zinc-300">
                        Checked In At:{' '}
                        <span className="font-mono">
                          {formatInTz(latestResult.checkedInAt, latestResult.branchTimezone)}
                        </span>{' '}
                        by {latestResult.scannedByName}
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
