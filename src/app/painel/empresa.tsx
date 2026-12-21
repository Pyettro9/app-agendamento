// Menu "Empresa": junta as configurações para a barra de abas ter só 5 itens no celular.
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { Badge, Card, Loading, Muted, Screen, Subtitle, Title } from '../../components/ui';
import { subscriptionInfo, useMyBusiness } from '../../context/BusinessContext';
import { PLANS, type Feature } from '../../lib/plans';
import { colors, radius, space } from '../../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const ITEMS: { href: string; icon: IconName; title: string; text: string; feature?: Feature }[] = [
  { href: '/painel/perfil', icon: 'storefront-outline', title: 'Dados da empresa', text: 'Nome, categoria, endereço, WhatsApp e confirmação de agendamentos.' },
  { href: '/painel/servicos', icon: 'pricetags-outline', title: 'Serviços', text: 'O que você oferece, duração e preço.' },
  { href: '/painel/horarios', icon: 'time-outline', title: 'Horário de funcionamento', text: 'Dias, horários e intervalo de almoço.' },
  { href: '/painel/bloqueios', icon: 'remove-circle-outline', title: 'Bloqueios, folgas e feriados', text: 'Feche um horário, um dia ou os feriados do ano.', feature: 'bloqueios' },
  { href: '/painel/link', icon: 'link-outline', title: 'Meu link e cores', text: 'Sua página de agendamento para o Instagram e o WhatsApp.', feature: 'pagina_agendamento' },
  { href: '/painel/profissionais', icon: 'people-circle-outline', title: 'Profissionais', text: 'Cada profissional com a sua agenda.', feature: 'varios_profissionais' },
  { href: '/painel/assinatura', icon: 'card-outline', title: 'Plano e assinatura', text: 'Essencial, Profissional ou Premium, mensal ou anual.' },
];

export default function EmpresaHub() {
  const { loading, business, subscription, plan, can } = useMyBusiness();
  if (loading) return <Loading />;
  const info = subscriptionInfo(subscription);

  return (
    <Screen>
      <Title>{business?.name || 'Sua empresa'}</Title>
      <Subtitle>
        {plan ? `Plano ${PLANS[plan].name}` : 'Sem plano ativo'} · {info.label}
      </Subtitle>
      {ITEMS.map((i) => {
        const locked = !!i.feature && !can(i.feature);
        return (
          <Card key={i.href} onPress={() => router.push(i.href as never)} style={locked ? { opacity: 0.6 } : undefined}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
              <View style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={i.icon} size={22} color={colors.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{i.title}</Text>
                <Muted>{i.text}</Muted>
              </View>
              {locked ? <Badge label="Upgrade" /> : <Ionicons name="chevron-forward" size={20} color={colors.muted} />}
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}
