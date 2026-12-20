// Versão Android/iOS: mapa dentro de uma WebView.
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { colors, radius } from '../../theme';
import { buildMapHtml, type MapMarker } from './mapHtml';

export type { MapMarker };

export function MapView({ markers, height = 220, onMarkerPress }: { markers: MapMarker[]; height?: number; onMarkerPress?: (id: string) => void }) {
  const html = useMemo(() => buildMapHtml(markers), [markers]);
  return (
    <View style={[styles.box, { height }]}>
      <WebView
        originWhitelist={['*']}
        source={{ html }}
        onMessage={(e) => onMarkerPress?.(e.nativeEvent.data)}
        scrollEnabled={false}
        nestedScrollEnabled
        style={{ flex: 1 }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: '#e8eef0' },
});
