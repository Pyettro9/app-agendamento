import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { CityPicker } from '../../components/CityPicker';
import { BusinessResults } from '../../components/BusinessResults';
import { Screen, SectionTitle } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { useBusinessSearch } from '../../hooks/useBusinessSearch';
import { APP_NAME, APP_TAGLINE, colors, radius, space } from '../../theme';

export default function Inicio() {
  const { categories, city, profile } = useApp();
  const [q, setQ] = useState('');
  const top = categories.filter((c) => c.parent_id === null);
  const { items, loading } = useBusinessSearch({});

  const submit = () => {
    if (q.trim()) router.push({ pathname: '/busca', params: { q: q.trim() } });
  };

  // Atalhos populares (subcategorias)
  const quick = ['barbearias', 'advogados', 'medicos', 'dentistas', 'psicologos', 'saloes']
    .map((s) => categories.find((c) => c.slug === s))
    .filter(Boolean) as typeof categories;

  return (
    <Screen>
      <Stack.Screen options={{ headerTitle: APP_NAME }} />
      <Text style={styles.hello}>{profile ? `Olá, ${profile.full_name.split(' ')[0]}!` : 'Olá!'}</Text>
      <Text style={styles.tagline}>{APP_TAGLINE}</Text>
      <CityPicker />

      <View style={styles.search}>
        <Ionicons name="search" size={20} color={colors.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Buscar: urologista, barbearia, advogado..."
          placeholderTextColor="#9AA5B1"
          style={styles.searchInput}
          returnKeyType="search"
          onSubmitEditing={submit}
        />
        {q ? (
          <Pressable accessibilityRole="button" onPress={submit} style={styles.searchBtn}>
            <Text style={{ color: '#fff', fontWeight: '700' }}>Buscar</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.quickRow}>
        {quick.map((c) => (
          <Pressable key={c.id} style={styles.quick} onPress={() => router.push(`/categoria/${c.id}`)}>
            <Text style={styles.quickText}>
              {c.icon} {c.name}
            </Text>
          </Pressable>
        ))}
      </View>

      <SectionTitle>Categorias</SectionTitle>
      <View style={styles.grid}>
        {top.map((c) => (
          <Pressable key={c.id} accessibilityRole="button" style={styles.cat} onPress={() => router.push(`/categoria/${c.id}`)}>
            <Text style={styles.catIcon}>{c.icon}</Text>
            <Text style={styles.catName}>{c.name}</Text>
          </Pressable>
        ))}
      </View>

      <SectionTitle>{city ? `Empresas em ${city}` : 'Empresas cadastradas'}</SectionTitle>
      <BusinessResults items={items} loading={loading} emptyText="Ainda não há empresas nesta cidade. Tente outra cidade ou 'Todas as cidades'." />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hello: { fontSize: 26, fontWeight: '800', color: colors.text },
  tagline: { fontSize: 15, color: colors.muted, marginTop: 2, marginBottom: space(2) },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingLeft: space(3),
    marginTop: space(3),
    minHeight: 52,
  },
  searchInput: { flex: 1, fontSize: 16, paddingHorizontal: space(2), paddingVertical: space(3), color: colors.text },
  searchBtn: { backgroundColor: colors.primary, paddingHorizontal: space(4), alignSelf: 'stretch', justifyContent: 'center', borderTopRightRadius: radius.md, borderBottomRightRadius: radius.md },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2), marginTop: space(3) },
  quick: { backgroundColor: colors.primarySoft, paddingHorizontal: space(3), paddingVertical: space(2), borderRadius: 999 },
  quickText: { color: colors.primaryDark, fontWeight: '600', fontSize: 14 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space(3) },
  cat: {
    flexGrow: 1,
    flexBasis: '45%',
    backgroundColor: '#fff',
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space(4),
    minHeight: 96,
  },
  catIcon: { fontSize: 28, marginBottom: space(2) },
  catName: { fontSize: 15, fontWeight: '700', color: colors.text },
});
