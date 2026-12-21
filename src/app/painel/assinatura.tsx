import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { api } from '../../api';
import { Badge, Button, Card, ErrorText, Loading, Muted, Row, Screen, SectionTitle } from '../../components/ui';
import { subscriptionInfo, useMyBusiness } from '../../context/BusinessContext';
import { billingSupported, closeBilling, loadPlans, subscribe, type BillingPeriod, type PlayCatalog } from '../../lib/billing';
import { formatBRL, PLAN_ORDER, PLANS, type Feature, type PlanId } from '../../lib/plans';
import { colors, radius, space } from '../../theme';

const PLAY_PACKAGE = 'com.agendacerta.app';
const SETUP_FEE_CENTS = 15000;
// Número do WhatsApp de suporte (só dígitos, com DDI). Vazio = WhatsApp pede o contato.
const SUPPORT_WHATSAPP = (process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP ?? '').replace(/\D/g, '');

/** Nome curto de cada recurso, para a linha "O que falta: ...". */
const FEATURE_LABELS: Record<Feature, string> = {
  pagina_agendamento: 'página de agendamento',
  whatsapp_mensagem: 'agendamento pelo WhatsApp',
  bloqueios: 'bloqueio de horários',
  varios_profissionais: 'mais profissionais',
  clientes: 'cadastro de clientes',
  historico: 'histórico de atendimentos',
  painel_do_dia: 'painel do dia',
  presenca: 'marcar presença e faltas',
  lembrete_whatsapp: 'lembrete pelo WhatsApp',
  relatorios: 'relatórios',
  clientes_sumidos: 'clientes sumidos',
  exportar: 'exportar planilha',
  qr_code: 'QR code',
  suporte_prioritario: 'suporte prioritário',
};

function missingFor(plan: PlanId): string[] {
  const p = PLANS[plan];
  const out = PLANS.premium.features.filter((f) => !p.features.includes(f)).map((f) => FEATURE_LABELS[f]);
  if (p.maxAppointmentsPerMonth !== null) out.unshift('agendamentos ilimitados');
  if (p.maxProfessionals !== null && plan !== 'essencial') {
    // Essencial já mostra "mais profissionais" pela lista de recursos.
    out.unshift('profissionais ilimitados');
  }
  return out;
}

function periodLabel(p: BillingPeriod | undefined) {
  return p === 'yearly' ? 'anual' : 'mensal';
}

export default function Assinatura() {
  const { business, subscription, plan: currentPlan, loading, reload } = useMyBusiness();
  const [chosenPeriod, setPeriod] = useState<BillingPeriod | null>(null);
  const [catalog, setCatalog] = useState<PlayCatalog>({});
  const [catalogLoading, setCatalogLoading] = useState(billingSupported);
  const [busy, setBusy] = useState<PlanId | null>(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!billingSupported) return;
    loadPlans()
      .then(setCatalog)
      .catch(() => setError('Não foi possível carregar os planos do Google Play.'))
      .finally(() => setCatalogLoading(false));
    return () => {
      closeBilling();
    };
  }, []);

  if (loading) return <Loading />;
  // Até a empresa mexer na alternância, mostra o período que ela já assina.
  const period: BillingPeriod =
    chosenPeriod ?? (subscription?.status !== 'trial' && subscription?.billing_period ? subscription.billing_period : 'monthly');
  const info = subscriptionInfo(subscription);
  const isTrial = subscription?.status === 'trial' && info.active;
  const paidPlan = info.active && !isTrial ? currentPlan : null;
  const paidPeriod: BillingPeriod = subscription?.billing_period ?? 'monthly';
  const isDemo = api.mode === 'demo' && !!api.demoSetPlan;
  const canBuy = billingSupported || isDemo;

  const choose = async (plan: PlanId) => {
    setError('');
    setMsg('');
    setBusy(plan);
    try {
      if (billingSupported) {
        await subscribe(plan, period, async (p) => {
          await api.verifyPlayPurchase(p);
        });
      } else if (isDemo) {
        await api.demoSetPlan!(plan, period);
      }
      await reload();
      setMsg(
        paidPlan
          ? `Plano alterado para ${PLANS[plan].name} (${periodLabel(period)}).`
          : `Plano ${PLANS[plan].name} ativado! Obrigado.`,
      );
    } catch (e: any) {
      setError(e?.message ?? 'Não foi possível concluir.');
    } finally {
      setBusy(null);
    }
  };

  const openSupport = () => {
    const text = encodeURIComponent(`Olá! Preciso de ajuda com a assinatura do Agenda Certa${business ? ` (${business.name})` : ''}.`);
    Linking.openURL(`https://wa.me/${SUPPORT_WHATSAPP}?text=${text}`);
  };

  const manageUrl = `https://play.google.com/store/account/subscriptions?package=${PLAY_PACKAGE}${
    subscription?.product_id ? `&sku=${subscription.product_id}` : ''
  }`;

  return (
    <Screen>
      <SectionTitle>Seu plano</SectionTitle>
      <Card>
        <Row>
          <Badge label={info.active ? 'Ativo' : 'Inativo'} tone={info.active ? 'success' : 'danger'} />
          {currentPlan ? <Badge label={isTrial ? 'Tudo liberado (Premium)' : PLANS[currentPlan].name} /> : null}
        </Row>
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, marginTop: space(2) }}>
          {paidPlan ? `${PLANS[paidPlan].name} ${periodLabel(paidPeriod)} — ${info.label}` : info.label}
        </Text>
        <Muted style={{ marginTop: space(2) }}>
          {isTrial
            ? 'No teste grátis você usa tudo do Premium. Escolha um plano abaixo para continuar depois do teste.'
            : 'Com o plano ativo sua empresa aparece nas buscas e recebe agendamentos. Sem plano, seus dados ficam guardados, mas a empresa some das buscas.'}
        </Muted>
      </Card>

      <SectionTitle>Escolha seu plano</SectionTitle>
      <View style={{ flexDirection: 'row', backgroundColor: colors.border, borderRadius: radius.md, padding: 4, marginBottom: space(4) }}>
        {(['monthly', 'yearly'] as BillingPeriod[]).map((p) => {
          const active = period === p;
          return (
            <Pressable
              key={p}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setPeriod(p)}
              style={{
                flex: 1,
                paddingVertical: space(2.5),
                borderRadius: radius.sm,
                alignItems: 'center',
                backgroundColor: active ? colors.card : 'transparent',
              }}
            >
              <Text style={{ fontWeight: '700', color: active ? colors.text : colors.muted }}>{p === 'monthly' ? 'Mensal' : 'Anual'}</Text>
              {p === 'yearly' ? <Text style={{ fontSize: 12, fontWeight: '700', color: colors.success }}>2 meses grátis</Text> : null}
            </Pressable>
          );
        })}
      </View>

      <ErrorText>{error}</ErrorText>
      {msg ? <Text style={{ color: colors.success, fontWeight: '700', marginBottom: space(3) }}>{msg}</Text> : null}

      {catalogLoading ? (
        <Loading />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(3) }}>
          {PLAN_ORDER.map((id) => {
            const p = PLANS[id];
            const offer = catalog[id]?.[period];
            const isCurrent = paidPlan === id && paidPeriod === period;
            const isCurrentTier = paidPlan === id;
            const cents = period === 'yearly' ? p.yearlyCents : p.monthlyCents;
            const price = offer?.price ?? formatBRL(cents);
            const missing = missingFor(id);
            const unavailable = billingSupported && !offer;
            const upgrade = paidPlan ? PLAN_ORDER.indexOf(id) > PLAN_ORDER.indexOf(paidPlan) : false;
            const buttonTitle = isCurrent
              ? 'Seu plano atual'
              : unavailable
                ? 'Indisponível no momento'
                : isCurrentTier
                  ? `Mudar para ${periodLabel(period)}`
                  : paidPlan
                    ? `${upgrade ? 'Fazer upgrade' : 'Mudar'} para ${p.name}`
                    : `Assinar ${p.name}`;
            return (
              <Card
                key={id}
                style={{
                  flexGrow: 1,
                  flexBasis: 220,
                  marginBottom: 0,
                  borderWidth: isCurrentTier || p.popular ? 2 : 1,
                  borderColor: isCurrentTier ? colors.primary : p.popular ? colors.warning : colors.border,
                }}
              >
                <Row style={{ flexWrap: 'wrap' }}>
                  <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{p.name}</Text>
                  {p.popular ? <Badge label="Mais popular" tone="warning" /> : null}
                  {isCurrentTier ? <Badge label="Seu plano" tone="success" /> : null}
                </Row>
                <Muted style={{ marginTop: space(1) }}>{p.tagline}</Muted>
                <Text style={{ fontSize: 26, fontWeight: '800', color: colors.text, marginTop: space(3) }}>
                  {price}
                  <Text style={{ fontSize: 15, fontWeight: '600', color: colors.muted }}>{period === 'yearly' ? '/ano' : '/mês'}</Text>
                </Text>
                {period === 'yearly' ? (
                  <Text style={{ color: colors.success, fontWeight: '700', fontSize: 13 }}>
                    2 meses grátis · equivale a {formatBRL(Math.round(p.yearlyCents / 12))}/mês
                  </Text>
                ) : (
                  <Muted style={{ fontSize: 13 }}>ou {formatBRL(p.yearlyCents)}/ano (2 meses grátis)</Muted>
                )}

                <View style={{ marginTop: space(3) }}>
                  {p.highlights.map((h) => (
                    <Text key={h} style={{ color: colors.text, fontSize: 14, marginBottom: space(1.5) }}>
                      ✓ {h}
                    </Text>
                  ))}
                </View>
                {missing.length ? (
                  <Muted style={{ marginTop: space(1), fontSize: 13 }}>
                    <Text style={{ fontWeight: '700' }}>O que falta: </Text>
                    {missing.join(', ')}.
                  </Muted>
                ) : (
                  <Muted style={{ marginTop: space(1), fontSize: 13 }}>Tudo incluído.</Muted>
                )}

                {canBuy ? (
                  <Button
                    title={buttonTitle}
                    variant={isCurrent ? 'outline' : p.popular ? 'primary' : 'outline'}
                    small
                    style={{ marginTop: space(3) }}
                    disabled={isCurrent || unavailable || (busy !== null && busy !== id)}
                    loading={busy === id}
                    onPress={() => choose(id)}
                  />
                ) : null}
              </Card>
            );
          })}
        </View>
      )}

      <Card style={{ marginTop: space(4) }}>
        <Text style={{ fontWeight: '700', color: colors.text, fontSize: 16 }}>Implantação</Text>
        <Muted style={{ marginTop: space(1) }}>
          {period === 'yearly'
            ? `No plano anual a implantação é grátis (normalmente ${formatBRL(SETUP_FEE_CENTS)}): cadastramos seus serviços, horários e profissionais para você.`
            : `Quer que a gente configure tudo para você (serviços, horários e profissionais)? A implantação custa ${formatBRL(SETUP_FEE_CENTS)}, paga uma vez à parte. No plano anual ela é grátis.`}
        </Muted>
      </Card>

      {billingSupported ? (
        <>
          <Muted style={{ marginTop: space(2), fontSize: 13 }}>
            Ao trocar de plano, a mudança vale na hora e o valor que sobrou do plano anterior vira dias no novo plano. O pagamento é feito pelo
            Google Play.
          </Muted>
          {subscription?.provider === 'google_play' ? (
            <Button title="Gerenciar ou cancelar no Google Play" variant="ghost" style={{ marginTop: space(2) }} onPress={() => Linking.openURL(manageUrl)} />
          ) : null}
        </>
      ) : (
        <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft, marginTop: space(3) }}>
          <Text style={{ fontWeight: '700', color: colors.primaryDark, fontSize: 16 }}>Assine pelo app Android</Text>
          <Muted style={{ marginTop: space(1) }}>
            {Platform.OS === 'web' ? 'No computador não é possível assinar. ' : ''}O pagamento da assinatura é feito pelo Google Play, no app Android
            Agenda Certa. Depois de assinar, você usa o painel normalmente aqui também, com os recursos do seu plano.
          </Muted>
          {isDemo ? (
            <Muted style={{ marginTop: space(2), fontSize: 13 }}>
              Modo demonstração: os botões acima simulam a escolha do plano para você testar os recursos de cada um. Nenhuma cobrança é feita.
            </Muted>
          ) : null}
        </Card>
      )}

      <Button title="Falar com o suporte no WhatsApp" variant="outline" style={{ marginTop: space(4) }} onPress={openSupport} />
    </Screen>
  );
}
