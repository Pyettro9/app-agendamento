import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl } from 'react-native';
import { api } from '../../api';
import { AppointmentCard } from '../../components/AppointmentCard';
import { PlanGate } from '../../components/PlanGate';
import { ReminderButton } from '../../components/premium/ReminderButton';
import { Badge, Button, Chip, ErrorText, Muted, Row, Screen, Subtitle, Title } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import { addDays, startOfDay } from '../../lib/format';
import { loadSentReminders, setReminderSent, type SentReminders } from '../../lib/premium';
import type { Appointment } from '../../lib/types';
import { space } from '../../theme';

export default function LembretesScreen() {
  return (
    <PlanGate feature="lembrete_whatsapp" title="Lembretes pelo WhatsApp">
      <Lembretes />
    </PlanGate>
  );
}

function Lembretes() {
  const { business } = useMyBusiness();
  const [offset, setOffset] = useState(1); // 0 = hoje, 1 = amanhã
  const [items, setItems] = useState<Appointment[]>([]);
  const [sent, setSent] = useState<SentReminders>({});
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!business) return;
    try {
      const day = addDays(startOfDay(new Date()), offset);
      const [list, s] = await Promise.all([
        api.listPremiumAppointments(business.id, day, addDays(day, 1), 'lembrete_whatsapp'),
        loadSentReminders(),
      ]);
      setItems(list.filter((a) => a.status === 'pending' || a.status === 'confirmed'));
      setSent(s);
      setError('');
    } catch (e: any) {
      setError(e.message);
    }
  }, [business, offset]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const mark = async (a: Appointment, value: boolean) => setSent(await setReminderSent(a.id, value));
  const done = items.filter((a) => sent[a.id]).length;

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await load();
            setRefreshing(false);
          }}
        />
      }
    >
      <Title>Lembretes</Title>
      <Subtitle>Toque em “Lembrar pelo WhatsApp”: a conversa abre com a mensagem pronta, é só enviar.</Subtitle>
      <Row style={{ marginBottom: space(2) }}>
        <Chip label="Amanhã" active={offset === 1} onPress={() => setOffset(1)} />
        <Chip label="Hoje" active={offset === 0} onPress={() => setOffset(0)} />
      </Row>
      <ErrorText>{error}</ErrorText>
      {items.length ? (
        <Muted style={{ marginBottom: space(3) }}>
          {done} de {items.length} lembrete(s) enviado(s). A marcação fica salva só neste aparelho.
        </Muted>
      ) : (
        <Muted>Nenhum atendimento {offset === 1 ? 'amanhã' : 'hoje'}.</Muted>
      )}
      {items.map((a) => (
        <AppointmentCard key={a.id} a={a} title={a.client_name}>
          {a.client_phone ? (
            <>
              <ReminderButton a={a} sent={!!sent[a.id]} onSent={(x) => mark(x, true)} />
              {sent[a.id] ? <Button title="Desmarcar" small variant="ghost" onPress={() => mark(a, false)} /> : null}
            </>
          ) : (
            <Badge label="Sem telefone" tone="warning" />
          )}
        </AppointmentCard>
      ))}
    </Screen>
  );
}
