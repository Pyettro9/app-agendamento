import { useEffect, useState } from 'react';
import { Linking, Text } from 'react-native';
import { api } from '../../api';
import { Badge, Button, Card, ErrorText, Loading, Muted, Screen, SectionTitle } from '../../components/ui';
import { subscriptionInfo, useMyBusiness } from '../../context/BusinessContext';
import { billingSupported, closeBilling, loadPlan, subscribe, SUBSCRIPTION_ID, type PlanInfo } from '../../lib/billing';
import { colors, space } from '../../theme';

const PLAY_PACKAGE = 'com.agendacerta.app';

export default function Assinatura() {
  const { business, subscription, loading, reload } = useMyBusiness();
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [planLoading, setPlanLoading] = useState(billingSupported);
  const [buying, setBuying] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!billingSupported) return;
    loadPlan()
      .then(setPlan)
      .catch(() => setError('Não foi possível carregar o plano do Google Play.'))
      .finally(() => setPlanLoading(false));
    return () => {
      closeBilling();
    };
  }, []);

  if (loading) return <Loading />;
  const info = subscriptionInfo(subscription);

  const buy = async () => {
    if (!plan) return;
    setError('');
    setMsg('');
    setBuying(true);
    try {
      await subscribe(plan, async (p) => {
        await api.verifyPlayPurchase(p);
      });
      await reload();
      setMsg('Assinatura ativada! Obrigado.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBuying(false);
    }
  };

  // Modo demonstração no navegador: simula a assinatura para testar o fluxo.
  const demoActivate = async () => {
    await api.verifyPlayPurchase({ productId: SUBSCRIPTION_ID, purchaseToken: 'demo' });
    await reload();
    setMsg('Assinatura de demonstração ativada.');
  };

  return (
    <Screen>
      <SectionTitle>Seu plano</SectionTitle>
      <Card>
        <Badge label={info.active ? 'Ativo' : 'Inativo'} tone={info.active ? 'success' : 'danger'} />
        <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, marginTop: space(2) }}>{info.label}</Text>
        <Muted style={{ marginTop: space(2) }}>
          Com o plano ativo sua empresa aparece nas buscas e recebe agendamentos. Sem plano, seus dados ficam guardados, mas a empresa some das buscas.
        </Muted>
      </Card>

      <SectionTitle>O que está incluído</SectionTitle>
      <Card>
        {[
          'Página da empresa com mapa, serviços e horários',
          'Agendamentos ilimitados',
          'Confirmação automática ou manual — você escolhe',
          'Painel no celular Android e no computador (navegador)',
          'Clientes de iPhone agendam pelo navegador',
        ].map((t) => (
          <Text key={t} style={{ color: colors.text, fontSize: 15, marginBottom: space(2) }}>
            ✓ {t}
          </Text>
        ))}
      </Card>

      <ErrorText>{error}</ErrorText>
      {msg ? <Text style={{ color: colors.success, fontWeight: '700', marginBottom: space(3) }}>{msg}</Text> : null}

      {billingSupported ? (
        planLoading ? (
          <Loading />
        ) : plan ? (
          <>
            <Button
              title={subscription?.status === 'active' ? 'Renovar / trocar forma de pagamento' : `Assinar por ${plan.price}/mês`}
              onPress={buy}
              loading={buying}
            />
            <Button
              title="Gerenciar assinatura no Google Play"
              variant="ghost"
              style={{ marginTop: space(2) }}
              onPress={() => Linking.openURL(`https://play.google.com/store/account/subscriptions?sku=${SUBSCRIPTION_ID}&package=${PLAY_PACKAGE}`)}
            />
          </>
        ) : (
          <Muted>O plano ainda não está disponível no Google Play. Tente novamente mais tarde.</Muted>
        )
      ) : (
        <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primarySoft }}>
          <Text style={{ fontWeight: '700', color: colors.primaryDark, fontSize: 16 }}>Assine pelo app Android</Text>
          <Muted style={{ marginTop: space(1) }}>
            O pagamento da assinatura é feito pelo Google Play, no app Android. Depois de assinar, você pode usar o painel normalmente aqui no computador.
          </Muted>
          {api.mode === 'demo' && business ? (
            <Button title="Simular assinatura (demonstração)" variant="outline" small style={{ marginTop: space(3) }} onPress={demoActivate} />
          ) : null}
        </Card>
      )}
    </Screen>
  );
}
