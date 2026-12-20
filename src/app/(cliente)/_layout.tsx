import { tabIcon } from '../../components/tabIcon';
import { Tabs } from 'expo-router/js-tabs';
import { colors } from '../../theme';


export default function ClienteTabs() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        headerTitleStyle: { fontWeight: '700' },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="inicio" options={{ title: 'Início', tabBarIcon: tabIcon('home-outline') }} />
      <Tabs.Screen name="agendamentos" options={{ title: 'Meus horários', tabBarIcon: tabIcon('calendar-outline') }} />
      <Tabs.Screen name="conta" options={{ title: 'Conta', tabBarIcon: tabIcon('person-outline') }} />
    </Tabs>
  );
}
