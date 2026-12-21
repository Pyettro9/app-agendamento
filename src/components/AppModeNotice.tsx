// Avisos de configuração do app (veja docs/auditoria-seguranca.md):
//  * DemoBanner: faixa fixa no topo enquanto o app está em modo demonstração;
//  * NotConfigured: tela no lugar do app quando um build publicado ficou sem
//    as chaves do Supabase (e sem EXPO_PUBLIC_DEMO=1), ou com a chave errada.
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { isSecretKeyInApp } from '../lib/supabase';
import { colors } from '../theme';

/** Faixa amarela no topo; o resto do app é desenhado logo abaixo dela. */
export function DemoBanner({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      <View style={[styles.banner, { paddingTop: insets.top + 4 }]} accessibilityRole="alert" testID="aviso-modo-demo">
        <Text style={styles.bannerText}>
          MODO DEMONSTRAÇÃO · dados de teste salvos só neste aparelho · não use sua senha de verdade
        </Text>
      </View>
      {/* A faixa já ocupa a área do relógio/entalhe: as telas abaixo não somam de novo. */}
      <SafeAreaInsetsContext.Provider value={{ ...insets, top: 0 }}>{children}</SafeAreaInsetsContext.Provider>
    </View>
  );
}

export function NotConfigured() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView contentContainerStyle={[styles.box, { paddingTop: insets.top + 32 }]}>
      <Text style={styles.title}>{isSecretKeyInApp ? 'Chave errada na configuração' : 'Site em configuração'}</Text>
      {isSecretKeyInApp ? (
        <Text style={styles.text}>
          A variável EXPO_PUBLIC_SUPABASE_ANON_KEY recebeu a chave SECRETA (service_role) do Supabase. Ela nunca pode ir
          no app ou no site. Troque pela chave “anon public” e gere uma nova chave secreta no painel do Supabase
          (Project Settings › API), porque esta já ficou exposta.
        </Text>
      ) : (
        <Text style={styles.text}>
          Este endereço ainda não foi ligado ao banco de dados. Volte mais tarde.{'\n\n'}
          Para o responsável: defina EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY (banco real) ou
          EXPO_PUBLIC_DEMO=1 (só demonstração) nas variáveis do build e publique de novo. Veja o LEIA-ME.md.
        </Text>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  banner: { backgroundColor: '#FFD43B', paddingBottom: 4, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: '#E0A800' },
  bannerText: { color: '#3D2E00', fontWeight: '800', fontSize: 12, textAlign: 'center' },
  box: { flexGrow: 1, padding: 24, backgroundColor: colors.bg, alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.text, marginBottom: 12, textAlign: 'center' },
  text: { fontSize: 16, color: colors.text, lineHeight: 22, maxWidth: 520, textAlign: 'center' },
});
