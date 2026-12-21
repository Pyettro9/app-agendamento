import { router, Stack } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppProvider, useApp } from '../context/AppContext';
import { Loading } from '../components/ui';
import { colors } from '../theme';
import { appMode } from '../lib/supabase';
import { DemoBanner, NotConfigured } from '../components/AppModeNotice';

function RootStack() {
  const { ready } = useApp();
  if (!ready) return <Loading />;
  return (
    <Stack
      screenOptions={({ navigation }) => ({
        // Link aberto direto (ex.: compartilhado no WhatsApp): mostra botão para o início.
        headerLeft: navigation.canGoBack()
          ? undefined
          : () => (
              <Pressable accessibilityRole="button" onPress={() => router.replace('/')} style={{ paddingHorizontal: 12 }}>
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 16 }}>‹ Início</Text>
              </Pressable>
            ),
        headerStyle: { backgroundColor: '#fff' },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '700' },
        contentStyle: { backgroundColor: colors.bg },
        headerBackTitle: 'Voltar',
      })}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="(cliente)" options={{ headerShown: false }} />
      <Stack.Screen name="painel" options={{ headerShown: false }} />
      <Stack.Screen name="entrar" options={{ title: 'Entrar' }} />
      <Stack.Screen name="cadastro" options={{ title: 'Criar conta' }} />
      <Stack.Screen name="empresa/[id]" options={{ title: 'Empresa' }} />
      <Stack.Screen name="agendar/[id]" options={{ title: 'Agendar horário' }} />
      <Stack.Screen name="categoria/[id]" options={{ title: 'Categoria' }} />
      <Stack.Screen name="busca" options={{ title: 'Buscar' }} />
      <Stack.Screen name="privacidade" options={{ title: 'Privacidade' }} />
      <Stack.Screen name="e/[slug]" options={{ headerShown: false, title: 'Agendar' }} />
    </Stack>
  );
}

export default function RootLayout() {
  // Build publicado sem as chaves do Supabase (e sem EXPO_PUBLIC_DEMO=1): não abre
  // em modo demonstração por acidente. Veja src/lib/supabase.ts.
  if (appMode === 'unconfigured') {
    return (
      <SafeAreaProvider>
        <StatusBar style="dark" />
        <NotConfigured />
      </SafeAreaProvider>
    );
  }
  const app = (
    <AppProvider>
      <StatusBar style="dark" />
      <RootStack />
    </AppProvider>
  );
  return <SafeAreaProvider>{appMode === 'demo' ? <DemoBanner>{app}</DemoBanner> : app}</SafeAreaProvider>;
}
