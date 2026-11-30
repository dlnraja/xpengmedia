import React, { useMemo } from 'react';
import qrcode from 'qrcode-generator';

/** Offline QR code (no third-party API), rendered as SVG. */
export const QrCode: React.FC<{ value: string; size?: number; label?: string }> = ({ value, size = 240, label }) => {
  const svg = useMemo(() => {
    try {
      const qr = qrcode(0, 'M');
      qr.addData(value);
      qr.make();
      return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
    } catch {
      return '';
    }
  }, [value]);
  if (!svg) return null;
  return (
    <div
      role="img"
      aria-label={label ?? value}
      className="rounded-2xl bg-white p-3"
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
};
