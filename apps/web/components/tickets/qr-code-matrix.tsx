'use client';

import QRCode from 'qrcode';
import { useEffect, useRef } from 'react';

export function QrCodeMatrix({
  value,
  size = 200,
  label = 'Scenovix Digital Ticket QR Code',
}: {
  value: string;
  size?: number;
  label?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !value) {
      return;
    }

    void QRCode.toCanvas(canvas, value, {
      width: size,
      margin: 3,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#09090B',
        light: '#FFFFFF',
      },
    });
  }, [size, value]);

  return (
    <div className="inline-flex flex-col items-center rounded-xl border border-zinc-200 bg-white p-3 shadow-sm">
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        aria-label={label}
        role="img"
        className="block rounded-md"
      />
    </div>
  );
}
