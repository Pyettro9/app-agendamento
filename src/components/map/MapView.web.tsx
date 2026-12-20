// Versão navegador (iPhone pelo Safari, Windows, etc.): mapa num iframe.
import { createElement, useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius } from '../../theme';
import { buildMapHtml, type MapMarker } from './mapHtml';

export type { MapMarker };

export function MapView({ markers, height = 220, onMarkerPress }: { markers: MapMarker[]; height?: number; onMarkerPress?: (id: string) => void }) {
  const html = useMemo(() => buildMapHtml(markers), [markers]);

  useEffect(() => {
    if (!onMarkerPress) return;
    const handler = (e: MessageEvent) => {
      if (e.data && typeof e.data.mapMarker === 'string') onMarkerPress(e.data.mapMarker);
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [onMarkerPress]);

  return (
    <View style={[styles.box, { height }]}>
      {createElement('iframe', {
        srcDoc: html,
        title: 'Mapa',
        style: { border: 0, width: '100%', height: '100%' },
        sandbox: 'allow-scripts allow-popups',
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: '#e8eef0' },
});
