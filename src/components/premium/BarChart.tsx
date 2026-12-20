// Gráficos simples feitos só com View (sem biblioteca): funcionam igual no
// Android e no navegador.
import { Text, View } from 'react-native';
import { colors, radius, space } from '../../theme';

type Item = { label: string; value: number; highlight?: boolean };

/** Barras horizontais: rótulo à esquerda, barra e valor. */
export function HBarChart({ items, format = String }: { items: Item[]; format?: (v: number) => string }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <View style={{ gap: space(2) }}>
      {items.map((i) => (
        <View key={i.label} style={{ flexDirection: 'row', alignItems: 'center', gap: space(2) }}>
          <Text numberOfLines={1} style={{ width: 110, fontSize: 13, color: colors.text }}>
            {i.label}
          </Text>
          <View style={{ flex: 1, height: 18, backgroundColor: colors.bg, borderRadius: radius.sm, overflow: 'hidden' }}>
            <View
              style={{
                width: `${(i.value / max) * 100}%`,
                height: '100%',
                backgroundColor: i.highlight ? colors.primary : colors.primarySoft,
                borderRadius: radius.sm,
              }}
            />
          </View>
          <Text style={{ width: 36, textAlign: 'right', fontSize: 13, fontWeight: '700', color: colors.text }}>{format(i.value)}</Text>
        </View>
      ))}
    </View>
  );
}

/** Colunas verticais (ex.: horários do dia). */
export function VBarChart({ items, height = 120 }: { items: Item[]; height?: number }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}>
      {items.map((i) => (
        <View key={i.label} style={{ flex: 1, alignItems: 'center' }}>
          <Text style={{ fontSize: 10, color: colors.muted, marginBottom: 2 }}>{i.value || ''}</Text>
          <View
            style={{
              width: '100%',
              height: Math.max(2, (i.value / max) * height),
              backgroundColor: i.highlight ? colors.primary : i.value ? colors.primarySoft : colors.border,
              borderTopLeftRadius: 4,
              borderTopRightRadius: 4,
            }}
          />
          <Text style={{ fontSize: 10, color: colors.muted, marginTop: 4 }}>{i.label}</Text>
        </View>
      ))}
    </View>
  );
}
