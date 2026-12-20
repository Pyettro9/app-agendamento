import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { RefreshControl } from 'react-native';
import { api } from '../../api';
import { AppointmentCard } from '../../components/AppointmentCard';
import { Button, Empty, ErrorText, Loading, Screen, SectionTitle } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { confirmAsync } from '../../lib/dialog';
import type { Appointment } from '../../lib/types';

export default function MeusHorarios() {
  const { profile } = useApp();
  const [items, setItems] = useState<Appointment[] | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!profile) return;
    try {
      setItems(await api.listMyAppointments());
      setError('');
    } catch (e: any) {
      setError(e.message);
    }
  }, [profile]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (!profile) {
    return (
      <Screen>
        <Empty
          title="Entre para ver seus horários"
          text="Crie uma conta grátis para agendar e acompanhar seus horários."
          action={<Button title="Entrar ou criar conta" onPress={() => router.push('/entrar')} />}
        />
      </Screen>
    );
  }
  if (!items) return <Loading />;

  const now = Date.now();
  const upcoming = items.filter((a) => new Date(a.ends_at).getTime() >= now && ['pending', 'confirmed'].includes(a.status)).reverse();
  const past = items.filter((a) => !upcoming.includes(a));

  const cancel = async (a: Appointment) => {
    if (!(await confirmAsync('Cancelar horário?', `${a.service_name} em ${a.business_name ?? 'empresa'}`, 'Cancelar horário'))) return;
    try {
      await api.setAppointmentStatus(a.id, 'cancelled');
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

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
      <ErrorText>{error}</ErrorText>
      <SectionTitle>Próximos</SectionTitle>
      {upcoming.length === 0 ? (
        <Empty title="Nenhum horário marcado" action={<Button title="Encontrar um profissional" onPress={() => router.push('/inicio')} />} />
      ) : (
        upcoming.map((a) => (
          <AppointmentCard key={a.id} a={a} title={a.business_name ?? 'Empresa'}>
            <Button title="Ver empresa" small variant="outline" onPress={() => router.push(`/empresa/${a.business_id}`)} />
            <Button title="Cancelar" small variant="danger" onPress={() => cancel(a)} />
          </AppointmentCard>
        ))
      )}
      {past.length ? (
        <>
          <SectionTitle>Histórico</SectionTitle>
          {past.map((a) => (
            <AppointmentCard key={a.id} a={a} title={a.business_name ?? 'Empresa'}>
              <Button title="Agendar de novo" small variant="ghost" onPress={() => router.push(`/empresa/${a.business_id}`)} />
            </AppointmentCard>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
