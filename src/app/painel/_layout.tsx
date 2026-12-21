import { Redirect } from 'expo-router';
import { empresaScreen } from '../../components/PainelNav';
import { premiumScreen } from '../../components/premium/PremiumNav';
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
        <Tabs.Screen name="profissionais" options={empresaScreen('Profissionais')} />
        <Tabs.Screen name="cliente/[id]" options={{ title: 'Cliente', href: null }} />
        {/* --- fim Plano Profissional --- */}
        <Tabs.Screen name="premium" options={{ title: 'Premium', tabBarIcon: tabIcon('diamond-outline') }} />
        {/* Menu Empresa: a 5ª aba; as configurações ficam dentro dele (barra com 5 itens no celular). */}
        <Tabs.Screen name="empresa" options={{ title: 'Empresa', tabBarIcon: tabIcon('storefront-outline') }} />
        <Tabs.Screen name="perfil" options={empresaScreen('Dados da empresa')} />
        <Tabs.Screen name="servicos" options={empresaScreen('Serviços')} />
        <Tabs.Screen name="horarios" options={empresaScreen('Horário de funcionamento')} />
        <Tabs.Screen name="assinatura" options={empresaScreen('Plano e assinatura')} />
        <Tabs.Screen name="link" options={empresaScreen('Meu link')} />
        <Tabs.Screen name="bloqueios" options={empresaScreen('Bloqueios e feriados')} />
        {/* Premium: telas internas do menu Premium (fora da barra). */}
        <Tabs.Screen name="lembretes" options={premiumScreen('Lembretes')} />
        <Tabs.Screen name="relatorios" options={premiumScreen('Relatórios')} />
        <Tabs.Screen name="sumidos" options={premiumScreen('Clientes sumidos')} />
        <Tabs.Screen name="exportar" options={premiumScreen('Exportar planilha')} />
        <Tabs.Screen name="qrcode" options={premiumScreen('QR code')} />
      </Tabs>
    </BusinessProvider>
  );
}
