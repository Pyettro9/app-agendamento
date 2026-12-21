// Telas do painel que ficam fora da barra de abas e voltam para um menu (hub).
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { Pressable } from 'react-native';
import { colors, space } from '../theme';

export function BackTo({ href, label }: { href: Href; label: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => (router.canGoBack() ? router.back() : router.replace(href))}
      style={{ paddingHorizontal: space(3), paddingVertical: space(2) }}
    >
      <Ionicons name="arrow-back" size={22} color={colors.text} />
    </Pressable>
  );
}

/** Opções de uma tela interna do menu Empresa (use no Tabs.Screen). */
export function empresaScreen(title: string) {
  return { title, href: null, headerLeft: () => <BackTo href="/painel/empresa" label="Voltar para Empresa" /> } as const;
}
