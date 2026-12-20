import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { BusinessResults } from '../components/BusinessResults';
import { CityPicker } from '../components/CityPicker';
import { Field, Screen, SectionTitle } from '../components/ui';
import { useApp } from '../context/AppContext';
import { useBusinessSearch } from '../hooks/useBusinessSearch';
import { normalize } from '../lib/format';
import { colors, space } from '../theme';

export default function Busca() {
  const params = useLocalSearchParams<{ q?: string }>();
  const [q, setQ] = useState(params.q ?? '');
  const { categories } = useApp();
  const { items, loading } = useBusinessSearch({ text: q, enabled: q.trim().length > 0 });

  // Sugere categorias que batem com o texto (ex.: "uro" -> Urologista)
  const nq = normalize(q);
  const suggestions = nq.length >= 2 ? categories.filter((c) => normalize(c.name).includes(nq)).slice(0, 8) : [];

  return (
    <Screen>
      <Field label="O que você procura?" value={q} onChangeText={setQ} placeholder="Ex.: urologista, barbearia, advogado trabalhista" autoFocus returnKeyType="search" />
      <CityPicker />
      {suggestions.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(2), marginTop: space(2) }}>
          {suggestions.map((c) => (
            <Pressable key={c.id} onPress={() => router.push(`/categoria/${c.id}`)} style={{ backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: space(3), paddingVertical: space(2) }}>
              <Text style={{ color: colors.primaryDark, fontWeight: '600' }}>Categoria: {c.name}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {q.trim() ? (
        <>
          <SectionTitle>Resultados</SectionTitle>
          <BusinessResults items={items} loading={loading} emptyText="Tente outra palavra ou escolha outra cidade." />
        </>
      ) : null}
    </Screen>
  );
}
