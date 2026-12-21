// Plano Essencial: "X de 100 este mês" + atalhos para o link e os bloqueios.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../api';
import { useMyBusiness } from '../context/BusinessContext';
import { PLANS } from '../lib/plans';
import { colors, radius, space } from '../theme';
import { Button, Card, Muted, Row } from './ui';

/** A partir de quantos % do limite sugerimos o plano Profissional. */
const WARN_RATIO = 0.8;

export function MonthUsageCard() {
  const { business, plan, can } = useMyBusiness();
  const [used, setUsed] = useState<number | null>(null);
  const limit = plan ? PLANS[plan].maxAppointmentsPerMonth : null;

  useFocusEffect(
    useCallback(() => {
      if (!business || limit == null) return;
      api.countMonthAppointments(business.id).then(setUsed).catch(() => setUsed(null));
    }, [business, limit]),
  );

  if (!business) return null;
  const showShortcuts = can('pagina_agendamento') || can('bloqueios');
  if (limit == null && !showShortcuts) return null;

  const pct = used != null && limit ? Math.min(1, used / limit) : 0;
  const warn = used != null && limit != null && used > limit * WARN_RATIO;
  const full = used != null && limit != null && used >= limit;
  const barColor = full ? colors.danger : warn ? colors.warning : colors.primary;

  return (
    <Card>
      {limit != null ? (
        <View style={{ marginBottom: showShortcuts ? space(3) : 0 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ fontWeight: '700', color: colors.text, fontSize: 15 }}>Agendamentos pelo app</Text>
            <Text style={{ fontWeight: '800', color: barColor }}>
              {used ?? '–'} de {limit} este mês
            </Text>
          </Row>
          <View style={{ height: 8, borderRadius: radius.sm, backgroundColor: colors.border, marginTop: space(2), overflow: 'hidden' }}>
            <View style={{ width: `${pct * 100}%`, height: '100%', backgroundColor: barColor }} />
          </View>
          {warn ? (
            <View style={{ marginTop: space(2) }}>
              <Muted>
                {full
                  ? 'Você atingiu o limite do plano Essencial: novos clientes não conseguem agendar pelo app até o mês virar.'
                  : 'Você está perto do limite do plano Essencial.'}{' '}
                No {PLANS.profissional.name} os agendamentos são ilimitados.
              </Muted>
              <Button title={`Conhecer o ${PLANS.profissional.name}`} small variant="outline" style={{ marginTop: space(2) }} onPress={() => router.push('/painel/assinatura')} />
            </View>
          ) : null}
        </View>
      ) : null}
      {showShortcuts ? (
        <Row style={{ flexWrap: 'wrap' }}>
          {can('pagina_agendamento') ? <Button title="🔗 Meu link" small variant="outline" onPress={() => router.push('/painel/link')} /> : null}
          {can('bloqueios') ? <Button title="⛔ Bloqueios e feriados" small variant="outline" onPress={() => router.push('/painel/bloqueios')} /> : null}
        </Row>
      ) : null}
    </Card>
  );
}
