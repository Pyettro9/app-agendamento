// QR code desenhado com View (Android). A matriz vem da biblioteca `uqr`
// (pequena, sem dependências). No navegador o QrCode.web.tsx usa SVG.
import { useMemo } from 'react';
import { View } from 'react-native';
import { encode } from 'uqr';

export function QrCode({ value, size = 220 }: { value: string; size?: number }) {
  const rows = useMemo(() => {
    const { data } = encode(value, { ecc: 'M', border: 2 });
    // Junta módulos pretos vizinhos da mesma linha num retângulo só (menos Views).
    return data.map((row) => {
      const runs: [number, number][] = [];
      let start = -1;
      row.forEach((dark, x) => {
        if (dark && start < 0) start = x;
        if ((!dark || x === row.length - 1) && start >= 0) {
          runs.push([start, (dark ? x + 1 : x) - start]);
          start = -1;
        }
      });
      return { runs, count: row.length };
    });
  }, [value]);

  const n = rows[0]?.count ?? 1;
  const cell = size / n;
  return (
    <View accessibilityRole="image" accessibilityLabel={`QR code: ${value}`} style={{ width: size, height: size, backgroundColor: '#fff' }}>
      {rows.map((r, y) =>
        r.runs.map(([x, w]) => (
          <View key={`${y}-${x}`} style={{ position: 'absolute', left: x * cell, top: y * cell, width: w * cell + 0.5, height: cell + 0.5, backgroundColor: '#000' }} />
        )),
      )}
    </View>
  );
}
