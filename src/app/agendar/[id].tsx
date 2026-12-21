import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../../api';
import { Button, Card, Chip, Empty, ErrorText, Field, Loading, Muted, Screen, SectionTitle } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { computeSlots, isDayBlocked, WEEKDAYS_SHORT, type Slot } from '../../lib/availability';
import { addDays, formatDate, formatDuration, formatPrice, formatTime, sameDay, startOfDay } from '../../lib/format';
import { professionalServes, type Business, type BusinessHours, type BusySlot, type Professional, type Service } from '../../lib/types';
import { colors, radius, space } from '../../theme';

const DAYS_AHEAD = 30;

export default function AgendarScreen() {
  const { id, service } = useLocalSearchParams<{ id: string; service?: string }>();
  const { profile } = useApp();

  const [biz, setBiz] = useState<Business | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [hours, setHours] = useState<BusinessHours[]>([]);
  const [serviceId, setServiceId] = useState<string | undefined>(service);
  const [day, setDay] = useState<Date>(startOfDay(new Date()));
  const [busy, setBusy] = useState<BusySlot[]>([]);
  const [blocks, setBlocks] = useState<BusySlot[]>([]); // Essencial: folgas, feriados e horários bloqueados
  const [slot, setSlot] = useState<Slot | null>(null);
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<null | { status: string; when: string }>(null);
  // Plano Profissional: profissional escolhido (null = qualquer um)
  const [pros, setPros] = useState<Professional[]>([]);
  const [proId, setProId] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    Promise.all([api.getBusiness(id), api.listServices(id), api.getHours(id), api.listBookingProfessionals(id).catch(() => [])])
      .then(([b, s, h, p]) => {
        setBiz(b);
        setPros(p);
        setServices(s);
        setHours(h);
        if (!service && s.length === 1) setServiceId(s[0].id);
        // Começa no primeiro dia em que a empresa abre.
        const today = startOfDay(new Date());
        for (let i = 0; i < 7; i++) {
          const d = addDays(today, i);
          const wh = h.find((x) => x.weekday === d.getDay());
          if (wh && !wh.closed) {
            setDay(d);
            break;
          }
        }
      })
      .finally(() => setLoading(false));
    const today = startOfDay(new Date());
    api.getBlockedSlots(id, today, addDays(today, DAYS_AHEAD + 1)).then(setBlocks).catch(() => setBlocks([]));
  }, [id, service]);

  const loadBusy = (d: Date) => {
    if (!id) return;
    setLoadingSlots(true);
    api
      .getProfessionalBusySlots(id, d, addDays(d, 1))
      .then(setBusy)
      .catch(() => setBusy([]))
      .finally(() => setLoadingSlots(false));
  };

  useEffect(() => {
    setSlot(null);
    loadBusy(day);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, day]);

  const svc = services.find((s) => s.id === serviceId);
  const eligible = useMemo(() => pros.filter((p) => professionalServes(p, serviceId)), [pros, serviceId]);
  const choosePro = eligible.length > 1;
  const pro = eligible.find((p) => p.id === proId) ?? null;
  const step = (n: number) => n + (choosePro ? 1 : 0);
  // Se o profissional escolhido não atende o serviço, vale "qualquer um" (pro = null).
  const pickPro = (pid: string | null) => {
    setProId(pid);
    setSlot(null);
  };
  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(startOfDay(new Date()), i)), []);
  const slots = useMemo(
    () =>
      svc && biz
        ? computeSlots({
            day,
            hours: hours.find((h) => h.weekday === day.getDay()),
            durationMin: svc.duration_min,
            stepMin: biz.slot_interval_min,
            busy,
            professionalId: pro?.id,
            professionalIds: eligible.map((p) => p.id),
            blocks,
          })
        : [],
    [svc, biz, day, hours, busy, pro, eligible, blocks],
  );

  if (loading) return <Loading />;
  if (!biz) return <Empty title="Empresa não encontrada" />;

  if (done) {
    const pending = done.status === 'pending';
    return (
      <Screen>
        <View style={{ alignItems: 'center', paddingVertical: space(8) }}>
          <Text style={{ fontSize: 56 }}>{pending ? '⏳' : '✅'}</Text>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, marginTop: space(3), textAlign: 'center' }}>
            {pending ? 'Pedido enviado!' : 'Horário agendado!'}
          </Text>
          <Muted style={{ textAlign: 'center', marginTop: space(2) }}>
            {biz.name}
            {'\n'}
            {done.when}
          </Muted>
          <Muted style={{ textAlign: 'center', marginTop: space(3) }}>
            {pending ? 'A empresa vai confirmar seu horário. Acompanhe em "Meus horários".' : 'Pagamento no local. Até lá!'}
          </Muted>
        </View>
        <Button title="Ver meus horários" onPress={() => router.replace('/agendamentos')} />
        <Button title="Voltar ao início" variant="ghost" onPress={() => router.replace('/inicio')} />
      </Screen>
    );
  }

  const book = async () => {
    if (!svc || !slot) return;
    if (!profile) {
      router.push({ pathname: '/entrar', params: { next: `/agendar/${biz.id}?service=${svc.id}` } });
      return;
    }
    if (profile.role !== 'client') {
      setError('Você está com uma conta de empresa. Para agendar, entre com uma conta de cliente.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const a = await api.createAppointment({ businessId: biz.id, serviceId: svc.id, startsAt: slot.start, notes, professionalId: pro?.id ?? null });
      const withName = choosePro ? pros.find((p) => p.id === a.professional_id)?.name : null;
      setDone({ status: a.status, when: `${formatDate(slot.start)} às ${formatTime(slot.start)} — ${svc.name}${withName ? ` com ${withName}` : ''}` });
    } catch (e: any) {
      setError(e.message ?? 'Não foi possível agendar.');
      loadBusy(day);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{biz.name}</Text>

      <SectionTitle>1. Escolha o serviço</SectionTitle>
      {services.map((s) => (
        <Card key={s.id} onPress={() => setServiceId(s.id)} style={s.id === serviceId ? styles.selected : undefined}>
          <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{s.name}</Text>
          <Muted>
            {formatDuration(s.duration_min)} · {formatPrice(s.price_cents)}
          </Muted>
        </Card>
      ))}

      {svc && choosePro ? (
        <>
          <SectionTitle>2. Escolha o profissional</SectionTitle>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <Chip label="Qualquer um" active={!pro} onPress={() => pickPro(null)} />
            {eligible.map((p) => (
              <Chip key={p.id} label={p.name} active={pro?.id === p.id} onPress={() => pickPro(p.id)} />
            ))}
          </View>
        </>
      ) : null}

      {svc ? (
        <>
          <SectionTitle>{step(2)}. Escolha o dia</SectionTitle>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space(2), paddingBottom: space(1), alignItems: 'flex-start' }}>
            {days.map((d) => {
              const h = hours.find((x) => x.weekday === d.getDay());
              const closed = !h || h.closed || isDayBlocked(d, blocks);
              const active = sameDay(d, day);
              return (
                <Pressable
                  key={d.toISOString()}
                  disabled={closed}
                  onPress={() => setDay(d)}
                  style={[styles.day, active && styles.dayActive, closed && { opacity: 0.4 }]}
                >
                  <Text style={[styles.dayWeek, active && { color: '#fff' }]}>{WEEKDAYS_SHORT[d.getDay()]}</Text>
                  <Text style={[styles.dayNum, active && { color: '#fff' }]}>{d.getDate()}</Text>
                  <Text style={[styles.dayWeek, active && { color: '#fff' }]}>{d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <SectionTitle>{step(3)}. Escolha o horário</SectionTitle>
          {loadingSlots ? (
            <Loading />
          ) : slots.length === 0 ? (
            <Muted>Sem horários livres neste dia. Escolha outro dia.</Muted>
          ) : (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {slots.map((s) => (
                <Chip key={s.label} label={s.label} active={slot?.label === s.label} onPress={() => setSlot(s)} />
              ))}
            </View>
          )}

          {slot ? (
            <>
              <SectionTitle>{step(4)}. Confirme</SectionTitle>
              <Card>
                <Text style={{ fontWeight: '700', color: colors.text, fontSize: 16 }}>{svc.name}</Text>
                <Muted>
                  {formatDate(slot.start)} às {slot.label} · {formatDuration(svc.duration_min)}
                </Muted>
                {choosePro ? <Muted>Profissional: {pro ? pro.name : 'qualquer um disponível'}</Muted> : null}
                <Muted>{formatPrice(svc.price_cents)} — pagamento no local</Muted>
              </Card>
              <Field label="Observação (opcional)" value={notes} onChangeText={setNotes} placeholder="Ex.: primeira consulta, prefiro o profissional João..." multiline maxLength={300} />
              <ErrorText>{error}</ErrorText>
              <Button title={profile ? 'Confirmar agendamento' : 'Entrar para agendar'} onPress={book} loading={saving} />
              {biz.requires_confirmation ? <Muted style={{ marginTop: space(2), textAlign: 'center' }}>Esta empresa confirma os agendamentos manualmente.</Muted> : null}
            </>
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  selected: { borderColor: colors.primary, borderWidth: 2, backgroundColor: colors.primarySoft },
  day: { width: 64, paddingVertical: space(2.5), borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', alignItems: 'center' },
  dayActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayWeek: { fontSize: 12, color: colors.muted, fontWeight: '600', textTransform: 'capitalize' },
  dayNum: { fontSize: 20, fontWeight: '800', color: colors.text, marginVertical: 2 },
});
