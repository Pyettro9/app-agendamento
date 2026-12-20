import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { useApp } from '../context/AppContext';
import type { Business, Category } from '../lib/types';
import { colors, space } from '../theme';
import { MapView, type MapMarker } from './map/MapView';
import { Avatar, Card, Chip, Empty, Loading, Muted, Row } from './ui';

export function categoryPath(id: number | null, categories: Category[]): string {
  const names: string[] = [];
  let cur = categories.find((c) => c.id === id);
  while (cur) {
    names.unshift(cur.name);
    cur = categories.find((c) => c.id === cur!.parent_id);
  }
  return names.slice(-2).join(' · ');
}

export function BusinessCard({ b }: { b: Business }) {
  const { categories } = useApp();
  return (
    <Card onPress={() => router.push(`/empresa/${b.id}`)}>
      <Row style={{ alignItems: 'flex-start', gap: space(3) }}>
        <Avatar name={b.name} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{b.name}</Text>
          <Text style={{ color: colors.primaryDark, fontSize: 13, fontWeight: '600', marginTop: 2 }}>{categoryPath(b.category_id, categories)}</Text>
          <Muted style={{ marginTop: space(1) }}>
            {b.address}
            {b.city ? ` — ${b.city}` : ''}
          </Muted>
        </View>
      </Row>
    </Card>
  );
}

/** Lista ou mapa dos resultados. */
export function BusinessResults({ items, loading, emptyText }: { items: Business[] | null; loading: boolean; emptyText: string }) {
  const [mode, setMode] = useState<'list' | 'map'>('list');
  const markers: MapMarker[] = useMemo(
    () =>
      (items ?? [])
        .filter((b) => b.lat != null && b.lng != null)
        .map((b) => ({ id: b.id, lat: b.lat!, lng: b.lng!, title: b.name, subtitle: b.address })),
    [items],
  );

  if (loading && !items) return <Loading />;
  if (!items?.length) return <Empty title="Nenhuma empresa encontrada" text={emptyText} />;

  return (
    <View>
      <Row style={{ marginBottom: space(2), justifyContent: 'space-between' }}>
        <Muted>
          {items.length} {items.length === 1 ? 'resultado' : 'resultados'}
        </Muted>
        <Row style={{ gap: 0 }}>
          <Chip label="Lista" active={mode === 'list'} onPress={() => setMode('list')} />
          <Chip label="Mapa" active={mode === 'map'} onPress={() => setMode('map')} />
        </Row>
      </Row>
      {mode === 'map' ? (
        <View style={{ marginBottom: space(3) }}>
          <MapView markers={markers} height={420} onMarkerPress={(id) => router.push(`/empresa/${id}`)} />
          {markers.length < items.length ? <Muted style={{ marginTop: space(2) }}>Algumas empresas ainda não têm localização no mapa.</Muted> : null}
        </View>
      ) : (
        items.map((b) => <BusinessCard key={b.id} b={b} />)
      )}
    </View>
  );
}
