import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { UpgradeCard } from '../../components/PlanGate';
import { Badge, Button, Card, Loading, Muted, Screen, SectionTitle, Subtitle, Title } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import { PLANS, type Feature } from '../../lib/plans';
import { openWhatsApp, SUPPORT_WHATSAPP, supportMessage } from '../../lib/premium';
import { colors, radius, space } from '../../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const ITEMS: { feature: Feature; href: string; icon: IconName; title: string; text: string }[] = [
  { feature: 'lembrete_whatsapp', href: '/painel/lembretes', icon: 'notifications-outline', title: 'Lembretes de amanhã', text: 'Lembre cada cliente pelo WhatsApp em 1 toque e reduza as faltas.' },
  { feature: 'relatorios', href: '/painel/relatorios', icon: 'bar-chart-outline', title: 'Relatórios mensais', text: 'Atendimentos, faltas, serviços mais procurados, horários cheios e faturamento.' },
  { feature: 'clientes_sumidos', href: '/painel/sumidos', icon: 'person-remove-outline', title: 'Clientes sumidos', text: 'Quem não volta há mais de 6 meses, com mensagem pronta para chamar de volta.' },
  { feature: 'exportar', href: '/painel/exportar', icon: 'download-outline', title: 'Exportar planilha', text: 'Clientes e agenda em CSV, abre direto no Excel.' },
  { feature: 'qr_code', href: '/painel/qrcode', icon: 'qr-code-outline', title: 'QR code para a recepção', text: 'Cartaz pronto para imprimir: o cliente aponta a câmera e agenda.' },
];

export default function PremiumHub() {
  const { loading, business, plan, can } = useMyBusiness();
  if (loading) return <Loading />;

  return (
    <Screen>
      <Title>Premium</Title>
      <Subtitle>Ferramentas para reduzir faltas, trazer clientes de volta e acompanhar seus resultados.</Subtitle>

      {!can('relatorios') ? <UpgradeCard feature="relatorios" title="Recursos Premium" hasPlan={!!plan} /> : null}

      {ITEMS.map((i) => {
        const locked = !can(i.feature);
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
              {locked ? <Badge label="Premium" /> : <Ionicons name="chevron-forward" size={20} color={colors.muted} />}
            </View>
          </Card>
        );
      })}

      {can('suporte_prioritario') ? (
        <>
        <SectionTitle>Suporte prioritário</SectionTitle>
        <Card>
          <Muted>Clientes Premium são atendidos primeiro. Fale direto com a nossa equipe pelo WhatsApp.</Muted>
          {SUPPORT_WHATSAPP ? (
            <Button
              title="Falar com o suporte no WhatsApp"
              style={{ marginTop: space(3) }}
              onPress={() => openWhatsApp(SUPPORT_WHATSAPP, supportMessage(business?.name ?? 'minha empresa', plan ? PLANS[plan].name : 'Premium'))}
            />
          ) : (
            <Muted style={{ marginTop: space(2), fontStyle: 'italic' }}>Número do suporte não configurado (EXPO_PUBLIC_SUPPORT_WHATSAPP).</Muted>
          )}
        </Card>
        </>
      ) : null}
    </Screen>
  );
}
