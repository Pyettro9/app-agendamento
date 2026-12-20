import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BusinessResults } from '../../components/BusinessResults';
import { CityPicker } from '../../components/CityPicker';
import { Empty, Screen, SectionTitle } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { useBusinessSearch } from '../../hooks/useBusinessSearch';
import { colors, radius, space } from '../../theme';

/** Mostra as subcategorias (ex.: Saúde > Médicos > Urologista) e as empresas. */
export default function CategoriaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { categories, city } = useApp();
  const catId = Number(id);
  const cat = categories.find((c) => c.id === catId);
  const children = categories.filter((c) => c.parent_id === catId);
  const { items, loading } = useBusinessSearch({ categoryId: catId, enabled: !!cat });

  if (!cat) return <Empty title="Categoria não encontrada" />;

  // Caminho: Saúde › Médicos
  const trail = [];
  let p = categories.find((c) => c.id === cat.parent_id);
  while (p) {
    trail.unshift(p);
    p = categories.find((c) => c.id === p!.parent_id);
  }

  return (
    <Screen>
      <Stack.Screen options={{ title: cat.name }} />
      {trail.length ? (
        <View style={styles.trail}>
          {trail.map((t) => (
            <Pressable key={t.id} onPress={() => router.replace(`/categoria/${t.id}`)}>
              <Text style={styles.trailText}>{t.name} ›</Text>
            </Pressable>
          ))}
          <Text style={[styles.trailText, { color: colors.text }]}>{cat.name}</Text>
        </View>
      ) : null}
      <CityPicker />

      {children.length ? (
        <>
          <SectionTitle>{cat.parent_id === null ? 'O que você procura?' : 'Especialidades'}</SectionTitle>
          <View style={styles.subs}>
            {children.map((c) => (
              <Pressable key={c.id} accessibilityRole="button" style={styles.sub} onPress={() => router.push(`/categoria/${c.id}`)}>
                <Text style={styles.subText}>
                  {c.icon ? `${c.icon}  ` : ''}
                  {c.name}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : null}

      <SectionTitle>
        {cat.name}
        {city ? ` em ${city}` : ''}
      </SectionTitle>
      <BusinessResults items={items} loading={loading} emptyText="Nenhuma empresa desta categoria nesta cidade ainda." />
    </Screen>
  );
}

const styles = StyleSheet.create({
  trail: { flexDirection: 'row', flexWrap: 'wrap', gap: space(1.5), marginBottom: space(1) },
  trailText: { color: colors.primary, fontWeight: '600', fontSize: 14 },
  subs: { flexDirection: 'row', flexWrap: 'wrap', gap: space(2) },
  sub: { backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: space(3.5), paddingVertical: space(3) },
  subText: { fontSize: 15, fontWeight: '600', color: colors.text },
});
