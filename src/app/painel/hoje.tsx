// Plano Profissional: painel do dia — atendimentos de hoje por profissional,
// com botões grandes para marcar presença.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, Text, View } from 'react-native';
import { api } from '../../api';
import { statusTone } from '../../components/AppointmentCard';
import { PlanGate } from '../../components/PlanGate';
import { Badge, Button, Card, Chip, Empty, ErrorText, Loading, Muted, Row, Screen, SectionTitle } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import { confirmAsync } from '../../lib/dialog';
import { addDays, formatTime, startOfDay, STATUS_LABEL } from '../../lib/format';
import type { Appointment, AppointmentStatus, Professional } from '../../lib/types';
import { colors, radius, space } from '../../theme';

export default function HojeScreen() {
  return (
    <PlanGate feature="painel_do_dia" title="Painel do dia" description="Veja os atendimentos de hoje por profissional e marque em 1 toque quem compareceu ou faltou.">
      <Hoje />
    </PlanGate>
  );
}

const NO_PRO = '_sem';

function Hoje() {
  const { business, loading, can } = useMyBusiness();
  const [items, setItems] = useState<Appointment[] | null>(null);
  const [pros, setPros] = useState<Professional[]>([]);
  const [filter, setFilter] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!business) return;
    try {
      const today = startOfDay(new Date());
      const [list, p] = await Promise.all([api.listBusinessAppointments(business.id, today, addDays(today, 1)), api.listProfessionals(business.id, true)]);
      setItems(list.filter((a) => a.status !== 'cancelled'));
      setPros(p);
      setError('');
    } catch (e: any) {
      setError(e.message);
      setItems([]);
    }
  }, [business]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // Agrupa por profissional, na ordem da equipe; dentro de cada um, por horário.
  const groups = useMemo(() => {
    const list = items ?? [];
    const out: { id: string; name: string; items: Appointment[] }[] = pros
      .map((p) => ({ id: p.id, name: p.name, items: list.filter((a) => a.professional_id === p.id) }))
      .filter((g) => g.items.length > 0 || pros.find((p) => p.id === g.id)?.active);
    const orphans = list.filter((a) => !a.professional_id || !pros.some((p) => p.id === a.professional_id));
    if (orphans.length) out.push({ id: NO_PRO, name: 'Sem profissional', items: orphans });
    return out;
  }, [items, pros]);

  if (loading) return <Loading />;
  if (!business) {
    return <Empty title="Cadastre sua empresa primeiro" action={<Button title="Configurar empresa" onPress={() => router.push('/painel/perfil')} />} />;
  }
  if (!items) return <Loading />;

  const setStatus = async (a: Appointment, status: AppointmentStatus) => {
    if (status === 'no_show' && !(await confirmAsync('Marcar falta?', `${a.client_name} — ${formatTime(a.starts_at)}`, 'Faltou'))) return;
    setBusyId(a.id);
    try {
      await api.setAppointmentStatus(a.id, status);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusyId(null);
    }
  };

  const shown = groups.filter((g) => !filter || g.id === filter);
  const total = items.length;
  const came = items.filter((a) => a.status === 'completed').length;
  const missed = items.filter((a) => a.status === 'no_show').length;
  const open = items.filter((a) => a.status === 'pending' || a.status === 'confirmed').length;
  const dateLabel = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' });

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
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, textTransform: 'capitalize' }}>{dateLabel}</Text>
      <Muted>
        {total} atendimento(s) · {open} a atender · {came} compareceu · {missed} faltou
      </Muted>
      <Row style={{ marginTop: space(2), justifyContent: 'space-between' }}>
        <Muted style={{ flex: 1 }}>Equipe: {pros.filter((p) => p.active).map((p) => p.name).join(', ') || '—'}</Muted>
        <Button title="Profissionais" small variant="ghost" onPress={() => router.push('/painel/profissionais')} />
      </Row>

      {groups.length > 1 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: space(3) }}>
          <Chip label="Todos" active={!filter} onPress={() => setFilter(null)} />
          {groups.map((g) => (
            <Chip key={g.id} label={`${g.name} (${g.items.length})`} active={filter === g.id} onPress={() => setFilter(g.id)} />
          ))}
        </View>
      ) : null}
      <ErrorText>{error}</ErrorText>

      {total === 0 ? <Empty title="Nenhum atendimento hoje" text="Os agendamentos de hoje aparecem aqui, separados por profissional." /> : null}

      {total > 0 &&
        shown.map((g) => (
          <View key={g.id}>
            <SectionTitle>
              {g.name} <Text style={{ color: colors.muted, fontWeight: '600', fontSize: 15 }}>· {g.items.length}</Text>
            </SectionTitle>
            {g.items.length === 0 ? <Muted>Sem atendimentos hoje.</Muted> : null}
            {g.items.map((a) => {
              const openItem = a.status === 'pending' || a.status === 'confirmed';
              return (
                <Card key={a.id} style={!openItem ? { opacity: 0.75 } : undefined}>
                  <Row style={{ alignItems: 'flex-start' }}>
                    <View style={{ width: 64 }}>
                      <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{formatTime(a.starts_at)}</Text>
                      <Text style={{ fontSize: 12, color: colors.muted }}>até {formatTime(a.ends_at)}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Pressable
                        disabled={!a.client_record_id || !can('clientes')}
                        onPress={() => router.push(`/painel/cliente/${a.client_record_id}`)}
                        accessibilityRole="link"
                      >
                        <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>
                          {a.client_name}
                          {a.client_record_id && can('clientes') ? <Text style={{ color: colors.primary }}> ›</Text> : null}
                        </Text>
                      </Pressable>
                      <Muted>{a.service_name}</Muted>
                      {a.notes ? <Muted style={{ fontStyle: 'italic' }}>“{a.notes}”</Muted> : null}
                    </View>
                    <Badge label={STATUS_LABEL[a.status]} tone={statusTone(a.status)} />
                  </Row>
                  {openItem && can('presenca') ? (
                    <Row style={{ marginTop: space(3) }}>
                      <BigButton label="✓ Compareceu" color={colors.success} disabled={busyId === a.id} onPress={() => setStatus(a, 'completed')} />
                      <BigButton label="✕ Faltou" color={colors.danger} disabled={busyId === a.id} onPress={() => setStatus(a, 'no_show')} />
                    </Row>
                  ) : null}
                </Card>
              );
            })}
          </View>
        ))}
    </Screen>
  );
}

function BigButton({ label, color, onPress, disabled }: { label: string; color: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: 56,
        borderRadius: radius.md,
        backgroundColor: color,
        alignItems: 'center',
        justifyContent: 'center',
        opacity: disabled ? 0.5 : pressed ? 0.85 : 1,
      })}
    >
      <Text style={{ color: '#fff', fontSize: 17, fontWeight: '800' }}>{label}</Text>
    </Pressable>
  );
}
