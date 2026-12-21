import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../../api';
import { PlanGate } from '../../components/PlanGate';
import { Avatar, Badge, Button, Card, Chip, ErrorText, Loading, Muted, Row, Screen, Subtitle, Title } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import { bookingPageUrl, openWhatsApp } from '../../lib/premium';
import { comebackMessage, monthsBetween, type ClientSummary } from '../../lib/reports';
import { colors, space } from '../../theme';

export default function SumidosScreen() {
  return (
    <PlanGate feature="clientes_sumidos" title="Clientes sumidos">
      <Sumidos />
    </PlanGate>
  );
}

const PERIODS = [3, 6, 12];

function Sumidos() {
  const { business } = useMyBusiness();
  const [months, setMonths] = useState(6);
  const [list, setList] = useState<ClientSummary[] | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!business) return;
    try {
      setList(await api.listLostClients(business.id, months));
      setError('');
    } catch (e: any) {
      setError(e.message);
    }
  }, [business, months]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!business) return null;
  const url = bookingPageUrl(business);

  return (
    <Screen>
      <Title>Clientes sumidos</Title>
      <Subtitle>Quem já foi atendido mas não volta há algum tempo e não tem horário marcado. Mande uma mensagem e traga de volta.</Subtitle>
      <Row style={{ marginBottom: space(2), flexWrap: 'wrap' }}>
        {PERIODS.map((m) => (
          <Chip key={m} label={`+ de ${m} meses`} active={months === m} onPress={() => { setList(null); setMonths(m); }} />
        ))}
      </Row>
      <ErrorText>{error}</ErrorText>
      {!list ? (
        error ? null : <Loading />
      ) : !list.length ? (
        <Muted>Nenhum cliente sumido há mais de {months} meses. 🎉</Muted>
      ) : (
        <>
          <Muted style={{ marginBottom: space(3) }}>{list.length} cliente(s), de quem sumiu há mais tempo para o mais recente.</Muted>
          {list.map((c) => {
            const ago = monthsBetween(c.lastVisit!);
            return (
              <Card key={c.key}>
                <View style={{ flexDirection: 'row', gap: space(3), alignItems: 'center' }}>
                  <Avatar name={c.name} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{c.name}</Text>
                    <Muted>
                      Última vez: {new Date(c.lastVisit!).toLocaleDateString('pt-BR')}
                      {c.lastService ? ` · ${c.lastService}` : ''}
                    </Muted>
                    <Muted style={{ fontSize: 12 }}>
                      {c.visits} atendimento(s){c.phone ? ` · ${c.phone}` : ''}
                    </Muted>
                  </View>
                  <Badge label={`há ${ago} meses`} tone="warning" />
                </View>
                <Row style={{ marginTop: space(3) }}>
                  {c.phone ? (
                    <Button title="Chamar no WhatsApp" small onPress={() => openWhatsApp(c.phone!, comebackMessage(c, business.name, url))} />
                  ) : (
                    <Badge label="Sem telefone" tone="neutral" />
                  )}
                </Row>
              </Card>
            );
          })}
        </>
      )}
    </Screen>
  );
}
