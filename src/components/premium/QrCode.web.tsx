// Navegador: QR em SVG (nítido na impressão e não depende de "imprimir fundos").
import { createElement, useMemo } from 'react';
import { renderSVG } from 'uqr';

export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const src = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(renderSVG(value, { ecc: 'M', border: 2 }))}`, [value]);
  return createElement('img', { src, className: 'qr', width: size, height: size, alt: `QR code: ${value}`, style: { display: 'block', imageRendering: 'pixelated' } });
}
