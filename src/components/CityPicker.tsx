import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../api';
import { useApp } from '../context/AppContext';
import { detectCity } from '../lib/geo';
import { colors, radius, space } from '../theme';
import { Button, ErrorText, Field } from './ui';

/** Botão "📍 Cidade" que abre a escolha de cidade. */
export function CityPicker() {
  const { city, setCity } = useApp();
  const [open, setOpen] = useState(false);
  const [cities, setCities] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) api.listCities().then(setCities).catch(() => setCities([]));
  }, [open]);

  const choose = (c: string) => {
    setCity(c.trim());
    setOpen(false);
    setTyped('');
  };

  const useLocation = async () => {
    setError('');
    setLocating(true);
    const r = await detectCity();
    setLocating(false);
    if (r.city) choose(r.city);
    else setError(r.error ?? 'Não foi possível identificar sua cidade.');
  };

  return (
    <>
      <Pressable accessibilityRole="button" onPress={() => setOpen(true)} style={styles.trigger}>
        <Ionicons name="location" size={18} color={colors.primary} />
        <Text style={styles.triggerText} numberOfLines={1}>
          {city || 'Todas as cidades'}
        </Text>
        <Ionicons name="chevron-down" size={16} color={colors.muted} />
      </Pressable>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Escolha a cidade</Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={() => setOpen(false)} hitSlop={12}>
                <Ionicons name="close" size={26} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Button title="📍 Usar minha localização" variant="outline" onPress={useLocation} loading={locating} />
              <View style={{ height: space(3) }} />
              <ErrorText>{error}</ErrorText>
              <Field label="Digite a cidade" value={typed} onChangeText={setTyped} placeholder="Ex.: Belo Horizonte" onSubmitEditing={() => typed.trim() && choose(typed)} returnKeyType="search" />
              {typed.trim() ? <Button title={`Usar "${typed.trim()}"`} onPress={() => choose(typed)} /> : null}

              <Text style={styles.listTitle}>Cidades com empresas cadastradas</Text>
              <Pressable style={styles.item} onPress={() => choose('')}>
                <Text style={styles.itemText}>Todas as cidades</Text>
              </Pressable>
              {cities.map((c) => (
                <Pressable key={c} style={styles.item} onPress={() => choose(c)}>
                  <Text style={[styles.itemText, c === city && { color: colors.primary, fontWeight: '700' }]}>{c}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: { flexDirection: 'row', alignItems: 'center', gap: space(1.5), alignSelf: 'flex-start', paddingVertical: space(1.5), maxWidth: '100%' },
  triggerText: { fontSize: 16, fontWeight: '700', color: colors.text, flexShrink: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { backgroundColor: colors.bg, width: '100%', maxWidth: 640, maxHeight: '88%', borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, padding: space(4) },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: space(4) },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: colors.text },
  listTitle: { fontSize: 14, fontWeight: '700', color: colors.muted, marginTop: space(5), marginBottom: space(2), textTransform: 'uppercase' },
  item: { paddingVertical: space(3.5), borderBottomWidth: 1, borderBottomColor: colors.border },
  itemText: { fontSize: 16, color: colors.text },
});
