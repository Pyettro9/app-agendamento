import { Redirect } from 'expo-router';
import { tabIcon } from '../../components/tabIcon';
import { Tabs } from 'expo-router/js-tabs';
import { BusinessProvider } from '../../context/BusinessContext';
import { useApp } from '../../context/AppContext';
import { colors } from '../../theme';


export default function PainelLayout() {
  const { profile } = useApp();
  if (!profile) return <Redirect href="/entrar" />;
  if (profile.role !== 'business') return <Redirect href="/inicio" />;

  return (
    <BusinessProvider>
      <Tabs
        screenOptions={{
          tabBarActiveTintColor: colors.primary,
          tabBarInactiveTintColor: colors.muted,
          headerTitleStyle: { fontWeight: '700' },
          sceneStyle: { backgroundColor: colors.bg },
        }}
      >
        <Tabs.Screen name="index" options={{ title: 'Agenda', tabBarIcon: tabIcon('calendar-outline') }} />
        {/* --- Plano Profissional --- */}
        <Tabs.Screen name="hoje" options={{ title: 'Hoje', tabBarIcon: tabIcon('today-outline') }} />
        <Tabs.Screen name="clientes" options={{ title: 'Clientes', tabBarIcon: tabIcon('people-outline') }} />
        {/* Fora da barra de abas: abertas pelo painel do dia e pela lista de clientes */}
        <Tabs.Screen name="profissionais" options={{ title: 'Profissionais', href: null }} />
        <Tabs.Screen name="cliente/[id]" options={{ title: 'Cliente', href: null }} />
        {/* --- fim Plano Profissional --- */}
        <Tabs.Screen name="servicos" options={{ title: 'Serviços', tabBarIcon: tabIcon('pricetags-outline') }} />
        <Tabs.Screen name="horarios" options={{ title: 'Horários', tabBarIcon: tabIcon('time-outline') }} />
        <Tabs.Screen name="perfil" options={{ title: 'Empresa', tabBarIcon: tabIcon('storefront-outline') }} />
        <Tabs.Screen name="assinatura" options={{ title: 'Plano', tabBarIcon: tabIcon('card-outline') }} />
        {/* Essencial: telas abertas pelos atalhos da Agenda (fora da barra de abas) */}
        <Tabs.Screen name="link" options={{ title: 'Meu link', href: null }} />
        <Tabs.Screen name="bloqueios" options={{ title: 'Bloqueios e feriados', href: null }} />
      </Tabs>
    </BusinessProvider>
  );
}
