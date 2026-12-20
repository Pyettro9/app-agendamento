// Navegação das telas Premium: ficam fora da barra de abas (href: null) e
// ganham um botão de voltar para o hub /painel/premium.
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { colors, space } from '../../theme';

export function BackToPremium() {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Voltar para Premium"
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/painel/premium'))}
      style={{ paddingHorizontal: space(3), paddingVertical: space(2) }}
    >
      <Ionicons name="arrow-back" size={22} color={colors.text} />
    </Pressable>
  );
}

/** Opções das telas internas do menu Premium (use no Tabs.Screen). */
export function premiumScreen(title: string) {
  return { title, href: null, headerLeft: () => <BackToPremium /> } as const;
}
