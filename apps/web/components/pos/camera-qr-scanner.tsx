'use client';

import jsQR from 'jsqr';
import { Camera, CameraOff, RefreshCw } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';

interface VideoDeviceOption {
  deviceId: string;
  label: string;
}

export function CameraQrScanner({
  disabled = false,
  isProcessing = false,
  onDetected,
}: {
  disabled?: boolean;
  isProcessing?: boolean;
  onDetected: (rawPayload: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastDetectedRef = useRef<{ value: string; timestamp: number }>({ value: '', timestamp: 0 });
  const isProcessingRef = useRef(isProcessing);

  const [active, setActive] = useState(false);
  const isStreamActive = active && !disabled;

  useEffect(() => {
    isProcessingRef.current = isProcessing;
  }, [isProcessing]);
  const [devices, setDevices] = useState<VideoDeviceOption[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setActive(false);
  }, []);

  const refreshDevices = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
      return;
    }
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = all
        .filter((d) => d.kind === 'videoinput')
        .map((d, index) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${index + 1}`,
        }));
      setDevices(videoInputs);
    } catch {
      // Ignore enumerate failure when permissions are not yet granted
    }
  }, []);

  const startScanner = useCallback(
    async (explicitDeviceId?: string) => {
      if (disabled) {
        return;
      }
      setCameraError(null);
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Browser camera access is unavailable in this environment. Use Manual Ticket Lookup or paste QR payload below.',
        );
        return;
      }

      stopStream();

      try {
        const videoConstraint: MediaTrackConstraints = explicitDeviceId
          ? { deviceId: { exact: explicitDeviceId } }
          : { facingMode: { ideal: 'environment' } };

        const stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false,
        });
        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        setActive(true);
        await refreshDevices();
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission denied. Allow camera access in browser settings or use Manual Fallback below.'
            : 'No usable camera stream found. You can still paste QR payloads or use Manual Lookup.';
        setCameraError(msg);
        stopStream();
      }
    },
    [disabled, refreshDevices, stopStream],
  );

  useEffect(() => {
    if (disabled && streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    }
  }, [disabled]);

  useEffect(() => {
    if (!isStreamActive) {
      return;
    }

    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || isProcessingRef.current) {
        return;
      }
      if (video.readyState < HTMLMediaElement.HAVE_ENOUGH_DATA) {
        return;
      }

      const width = video.videoWidth;
      const height = video.videoHeight;
      if (!width || !height) {
        return;
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        return;
      }

      ctx.drawImage(video, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const decoded = jsQR(imageData.data, imageData.width, imageData.height, {
        inversionAttempts: 'dontInvert',
      });

      if (decoded?.data) {
        const now = Date.now();
        const prev = lastDetectedRef.current;
        if (prev.value === decoded.data && now - prev.timestamp < 3000) {
          return;
        }
        lastDetectedRef.current = { value: decoded.data, timestamp: now };
        onDetected(decoded.data);
      }
    }, 180);

    return () => {
      window.clearInterval(timer);
    };
  }, [isStreamActive, onDetected]);

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {!isStreamActive ? (
            <Button
              type="button"
              size="sm"
              disabled={disabled}
              onClick={() => void startScanner(selectedDeviceId || undefined)}
            >
              <Camera className="h-4 w-4" aria-hidden="true" />
              Start Camera Scanner
            </Button>
          ) : (
            <Button type="button" size="sm" variant="destructive" onClick={stopStream}>
              <CameraOff className="h-4 w-4" aria-hidden="true" />
              Stop Camera
            </Button>
          )}

          {devices.length > 1 ? (
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Select scanner camera"
                value={selectedDeviceId}
                onChange={(e) => {
                  const id = e.target.value;
                  setSelectedDeviceId(id);
                  if (isStreamActive) {
                    void startScanner(id || undefined);
                  }
                }}
                className="flex h-9 rounded-md border border-zinc-700 bg-zinc-950 px-2.5 text-xs text-white"
              >
                <option value="">Default Rear Camera</option>
                {devices.map((d) => (
                  <option key={d.deviceId} value={d.deviceId}>
                    {d.label}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="icon-sm"
                variant="outline"
                aria-label="Refresh cameras"
                onClick={() => void refreshDevices()}
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {cameraError ? (
        <div
          role="alert"
          className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200"
        >
          {cameraError}
        </div>
      ) : null}

      <div className="relative overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950">
        <video
          ref={videoRef}
          playsInline
          muted
          className={isStreamActive ? 'aspect-video w-full object-cover' : 'hidden'}
        />
        {!isStreamActive ? (
          <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 p-6 text-center text-xs text-zinc-400">
            <Camera className="h-8 w-8 text-zinc-600" aria-hidden="true" />
            <p className="font-medium text-zinc-300">Camera Preview Idle</p>
            <p className="max-w-xs text-zinc-500">
              Start camera to decode Scenovix QR entry tickets continuously, or use token / manual
              lookup.
            </p>
          </div>
        ) : (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-48 w-48 rounded-2xl border-2 border-amber-400/80 shadow-[0_0_0_9999px_rgba(9,9,11,0.35)]" />
          </div>
        )}
        <canvas ref={canvasRef} className="hidden" />
      </div>
    </div>
  );
}
