import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Linking, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../../api';
import { AppointmentCard } from '../../components/AppointmentCard';
import { MonthUsageCard } from '../../components/MonthUsageCard';
import { ReminderButton } from '../../components/premium/ReminderButton';
import { setReminderSent } from '../../lib/premium';
import { Button, Card, Empty, ErrorText, Loading, Muted, Screen, SectionTitle } from '../../components/ui';
import { subscriptionInfo, useMyBusiness } from '../../context/BusinessContext';
import { WEEKDAYS_SHORT } from '../../lib/availability';
import { confirmAsync } from '../../lib/dialog';
import { addDays, sameDay, startOfDay, whatsappLink } from '../../lib/format';
import type { Appointment, AppointmentStatus } from '../../lib/types';
import { colors, radius, space } from '../../theme';

export default function AgendaEmpresa() {
  const { business, subscription, loading, reload, can } = useMyBusiness();
  const [day, setDay] = useState(startOfDay(new Date()));
  const [items, setItems] = useState<Appointment[]>([]);
  const [pending, setPending] = useState<Appointment[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [hasServices, setHasServices] = useState(true);

  const load = useCallback(async () => {
    if (!business) return;
    try {
      const today = startOfDay(new Date());
      const [dayList, next60, services] = await Promise.all([
        api.listBusinessAppointments(business.id, day, addDays(day, 1)),
        api.listBusinessAppointments(business.id, today, addDays(today, 60)),
        api.listServices(business.id),
      ]);
      setItems(dayList);
      setPending(next60.filter((a) => a.status === 'pending'));
      setHasServices(services.length > 0);
      setError('');
    } catch (e: any) {
      setError(e.message);
    }
  }, [business, day]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const days = useMemo(() => Array.from({ length: 21 }, (_, i) => addDays(startOfDay(new Date()), i - 1)), []);

  if (loading) return <Loading />;
  if (!business) {
    return (
      <Screen>
        <Empty
          title="Bem-vindo! Vamos configurar sua empresa"
          text="Cadastre nome, categoria e endereço. Depois adicione serviços e horários."
          action={<Button title="Configurar empresa" onPress={() => router.push('/painel/perfil')} />}
        />
      </Screen>
    );
  }

  const sub = subscriptionInfo(subscription);

  const setStatus = async (a: Appointment, status: AppointmentStatus, ask?: string) => {
    if (ask && !(await confirmAsync(ask, `${a.client_name} — ${a.service_name}`, 'Sim'))) return;
    try {
      await api.setAppointmentStatus(a.id, status);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const actions = (a: Appointment) => {
    const contact = a.client_phone ? (
      <>
        {/* Premium: só aparece em agendamentos futuros e se o plano libera. */}
        <ReminderButton a={a} onSent={(x) => setReminderSent(x.id, true)} />
        <Button title="WhatsApp" small variant="ghost" onPress={() => Linking.openURL(whatsappLink(a.client_phone!, `Olá ${a.client_name}, aqui é da ${business.name}.`))} />
      </>
    ) : null;
    if (a.status === 'pending')
      return (
        <>
          <Button title="Confirmar" small onPress={() => setStatus(a, 'confirmed')} />
          <Button title="Recusar" small variant="danger" onPress={() => setStatus(a, 'cancelled', 'Recusar este agendamento?')} />
          {contact}
        </>
      );
    if (a.status === 'confirmed') {
      const started = new Date(a.starts_at).getTime() <= Date.now();
      return (
        <>
          {started ? <Button title="Concluído" small onPress={() => setStatus(a, 'completed')} /> : null}
          {started && can('presenca') ? <Button title="Faltou" small variant="outline" onPress={() => setStatus(a, 'no_show')} /> : null}
          <Button title="Cancelar" small variant="danger" onPress={() => setStatus(a, 'cancelled', 'Cancelar este agendamento?')} />
          {contact}
        </>
      );
    }
    return contact;
  };

  const checklist = [
    !hasServices && { text: 'Cadastre pelo menos um serviço', go: '/painel/servicos' },
    !business.is_published && { text: 'Publique sua empresa para aparecer nas buscas', go: '/painel/perfil' },
    !sub.active && { text: 'Sua assinatura venceu — sua empresa não aparece para clientes', go: '/painel/assinatura' },
  ].filter(Boolean) as { text: string; go: string }[];

  return (
    <Screen
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await Promise.all([reload(), load()]);
            setRefreshing(false);
          }}
        />
      }
    >
      <Text style={styles.name}>{business.name}</Text>
      <Muted>
        {sub.label} · {business.requires_confirmation ? 'Você confirma cada agendamento' : 'Agendamentos confirmados automaticamente'}
      </Muted>

      {checklist.map((c) => (
        <Card key={c.text} onPress={() => router.push(c.go as never)} style={{ backgroundColor: colors.warningSoft, borderColor: colors.warningSoft, marginTop: space(3), marginBottom: 0 }}>
          <Text style={{ color: colors.warning, fontWeight: '700' }}>⚠️ {c.text} ›</Text>
        </Card>
      ))}
      <View style={{ height: space(2) }} />
      <MonthUsageCard />
      <ErrorText>{error}</ErrorText>

      {pending.length ? (
        <>
          <SectionTitle>Aguardando sua confirmação ({pending.length})</SectionTitle>
          {pending.map((a) => (
            <AppointmentCard key={a.id} a={a} title={a.client_name}>
              {actions(a)}
            </AppointmentCard>
          ))}
        </>
      ) : null}

      <SectionTitle>Agenda do dia</SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space(2), paddingBottom: space(3), alignItems: 'flex-start' }}>
        {days.map((d) => {
          const active = sameDay(d, day);
          return (
            <Pressable key={d.toISOString()} onPress={() => setDay(d)} style={[styles.day, active && styles.dayActive]}>
              <Text style={[styles.dayWeek, active && { color: '#fff' }]}>{sameDay(d, new Date()) ? 'Hoje' : WEEKDAYS_SHORT[d.getDay()]}</Text>
              <Text style={[styles.dayNum, active && { color: '#fff' }]}>{d.getDate()}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {items.length === 0 ? (
        <Muted>Nenhum agendamento neste dia.</Muted>
      ) : (
        items.map((a) => (
          <AppointmentCard key={a.id} a={a} title={a.client_name}>
            {actions(a)}
          </AppointmentCard>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: { fontSize: 22, fontWeight: '800', color: colors.text },
  day: { width: 56, paddingVertical: space(2), borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', alignItems: 'center' },
  dayActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayWeek: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  dayNum: { fontSize: 18, fontWeight: '800', color: colors.text },
});
