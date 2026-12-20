// Plano Essencial: bloquear um horário, um dia inteiro (folga) ou feriados.
import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { api } from '../../api';
import { PlanGate } from '../../components/PlanGate';
import { Badge, Button, Card, Chip, ErrorText, Field, Loading, Muted, Row, Screen, SectionTitle } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import { atMinutes, isDayBlocked, isValidTime, toMinutes, WEEKDAYS_SHORT } from '../../lib/availability';
import { confirmAsync } from '../../lib/dialog';
import { addDays, formatDate, formatTime, sameDay, startOfDay } from '../../lib/format';
import { nationalHolidays, type Holiday } from '../../lib/holidays';
import type { TimeBlock } from '../../lib/types';
import { colors, radius, space } from '../../theme';

const DAYS_AHEAD = 90;
const LIST_DAYS = 400;

export default function Bloqueios() {
  return (
    <PlanGate feature="bloqueios">
      <BloqueiosConteudo />
    </PlanGate>
  );
}

function BloqueiosConteudo() {
  const { business, loading } = useMyBusiness();
  const [blocks, setBlocks] = useState<TimeBlock[]>([]);
  const [day, setDay] = useState(startOfDay(new Date()));
  const [from, setFrom] = useState('12:00');
  const [to, setTo] = useState('13:00');
  const [reason, setReason] = useState('');
  const [year, setYear] = useState(new Date().getFullYear());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const today = useMemo(() => startOfDay(new Date()), []);
  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(today, i)), [today]);

  const load = useCallback(async () => {
    if (!business) return;
    try {
      setBlocks(await api.listTimeBlocks(business.id, today, addDays(today, LIST_DAYS)));
    } catch (e: any) {
      setError(e.message);
    }
  }, [business, today]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  if (loading) return <Loading />;
  if (!business) return <Screen><Muted>Cadastre sua empresa primeiro.</Muted></Screen>;

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    setError('');
    setMsg('');
    try {
      await fn();
      await load();
      setMsg(ok);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const blockSlot = () => {
    if (!isValidTime(from) || !isValidTime(to)) return setError('Use horários no formato HH:MM, por exemplo 14:30.');
    if (toMinutes(to) <= toMinutes(from)) return setError('O fim precisa ser depois do início.');
    const starts = atMinutes(day, toMinutes(from));
    if (starts.getTime() < Date.now() - 60_000 && sameDay(day, today)) return setError('Esse horário já passou.');
    run(
      () => api.addTimeBlocks(business.id, [{ kind: 'slot', starts_at: starts, ends_at: atMinutes(day, toMinutes(to)), reason: reason.trim() }]),
      `Bloqueado ${formatDate(day)} das ${from} às ${to}.`,
    ).then(() => setReason(''));
  };

  const blockDay = () => {
    if (isDayBlocked(day, blocks)) return setError('Esse dia já está bloqueado.');
    run(
      () => api.addTimeBlocks(business.id, [{ kind: 'day', starts_at: day, ends_at: addDays(day, 1), reason: reason.trim() || 'Folga' }]),
      `Folga marcada em ${formatDate(day)} — os horários desse dia não aparecem mais para os clientes.`,
    ).then(() => setReason(''));
  };

  const dayBlocks = (d: Date) =>
    blocks.filter((b) => b.kind !== 'slot' && new Date(b.starts_at).getTime() <= d.getTime() && new Date(b.ends_at).getTime() >= addDays(d, 1).getTime());

  const toggleHoliday = (h: Holiday) => {
    const existing = dayBlocks(h.date);
    if (existing.length) {
      run(() => Promise.all(existing.map((b) => api.deleteTimeBlock(b.id))), `${h.name} liberado.`);
    } else {
      run(
        () => api.addTimeBlocks(business.id, [{ kind: 'holiday', starts_at: h.date, ends_at: addDays(h.date, 1), reason: h.name }]),
        `${h.name} bloqueado.`,
      );
    }
  };

  const holidays = nationalHolidays(year);
  const upcomingHolidays = holidays.filter((h) => h.date >= today);
  const missing = upcomingHolidays.filter((h) => !h.optional && !isDayBlocked(h.date, blocks));

  const blockAllHolidays = () =>
    run(
      () => api.addTimeBlocks(business.id, missing.map((h) => ({ kind: 'holiday' as const, starts_at: h.date, ends_at: addDays(h.date, 1), reason: h.name }))),
      `${missing.length} feriado(s) bloqueado(s).`,
    );

  const remove = async (b: TimeBlock) => {
    if (!(await confirmAsync('Remover bloqueio?', 'Os horários voltam a ficar disponíveis para os clientes.', 'Remover'))) return;
    run(() => api.deleteTimeBlock(b.id), 'Bloqueio removido.');
  };

  return (
    <Screen>
      <Muted>Bloqueie horários em que você não pode atender. Eles somem da sua página e do app, e ninguém consegue agendar neles.</Muted>

      <SectionTitle>1. Escolha o dia</SectionTitle>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space(2), paddingBottom: space(1) }}>
        {days.map((d) => {
          const active = sameDay(d, day);
          const blocked = isDayBlocked(d, blocks);
          return (
            <Pressable
              key={d.toISOString()}
              accessibilityRole="button"
              accessibilityLabel={`${d.toLocaleDateString('pt-BR')}${blocked ? ' (bloqueado)' : ''}`}
              onPress={() => setDay(d)}
              style={[styles.day, active && styles.dayActive, blocked && !active && styles.dayBlocked]}
            >
              <Text style={[styles.dayWeek, active && { color: '#fff' }]}>{WEEKDAYS_SHORT[d.getDay()]}</Text>
              <Text style={[styles.dayNum, active && { color: '#fff' }]}>{d.getDate()}</Text>
              <Text style={[styles.dayWeek, active && { color: '#fff' }]}>{d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <SectionTitle>2. O que bloquear</SectionTitle>
      <Card>
        <Text style={styles.cardTitle}>Um horário</Text>
        <Row style={{ alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Field label="Das" value={from} onChangeText={setFrom} placeholder="12:00" maxLength={5} keyboardType="numbers-and-punctuation" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="Até" value={to} onChangeText={setTo} placeholder="13:00" maxLength={5} keyboardType="numbers-and-punctuation" />
          </View>
        </Row>
        <Field label="Motivo (só você vê)" value={reason} onChangeText={setReason} placeholder="Ex.: médico, reunião, folga" maxLength={80} />
        <Button title={`Bloquear ${formatDate(day)} das ${from} às ${to}`} onPress={blockSlot} loading={busy} />
        <Text style={[styles.cardTitle, { marginTop: space(5) }]}>O dia inteiro (folga)</Text>
        <Button title={`Folga em ${formatDate(day)}`} variant="outline" onPress={blockDay} disabled={busy} />
      </Card>

      <ErrorText>{error}</ErrorText>
      {msg ? <Text style={{ color: colors.success, marginBottom: space(3), fontWeight: '600' }}>{msg}</Text> : null}

      <SectionTitle>Feriados nacionais</SectionTitle>
      <Row style={{ marginBottom: space(2) }}>
        {[today.getFullYear(), today.getFullYear() + 1].map((y) => (
          <Chip key={y} label={String(y)} active={year === y} onPress={() => setYear(y)} />
        ))}
      </Row>
      {missing.length ? (
        <Button title={`Bloquear todos os ${missing.length} feriados oficiais que faltam`} variant="outline" small onPress={blockAllHolidays} disabled={busy} style={{ marginBottom: space(3) }} />
      ) : null}
      <Card>
        {holidays.map((h, i) => {
          const past = h.date < today;
          const blocked = isDayBlocked(h.date, blocks);
          return (
            <View key={h.name + i} style={[styles.holidayRow, i > 0 && styles.divider, past && { opacity: 0.45 }]}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '600', color: colors.text }}>{h.name}</Text>
                <Muted>
                  {h.date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long' })}
                  {h.optional ? ' · ponto facultativo' : ''}
                </Muted>
              </View>
              {past ? (
                <Muted>Já passou</Muted>
              ) : (
                <Button
                  title={blocked ? '✓ Bloqueado' : 'Bloquear'}
                  small
                  variant={blocked ? 'primary' : 'outline'}
                  onPress={() => toggleHoliday(h)}
                  disabled={busy}
                />
              )}
            </View>
          );
        })}
      </Card>
      <Muted>Toque em "✓ Bloqueado" para liberar o feriado de novo. Feriados estaduais e municipais você bloqueia como folga.</Muted>

      <SectionTitle>Próximos bloqueios</SectionTitle>
      {blocks.length === 0 ? <Muted>Nenhum bloqueio marcado.</Muted> : null}
      {blocks.map((b) => {
        const s = new Date(b.starts_at);
        const e = new Date(b.ends_at);
        const whole = b.kind !== 'slot';
        return (
          <Card key={b.id}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: '700', color: colors.text }}>
                  {formatDate(s)}
                  {whole ? ' — dia inteiro' : ` — ${formatTime(s)} às ${formatTime(e)}`}
                </Text>
                {b.reason ? <Muted>{b.reason}</Muted> : null}
              </View>
              <Badge label={b.kind === 'holiday' ? 'Feriado' : b.kind === 'day' ? 'Folga' : 'Horário'} tone={b.kind === 'slot' ? 'neutral' : 'warning'} />
            </Row>
            <Button title="Remover" small variant="danger" style={{ marginTop: space(3), alignSelf: 'flex-start' }} onPress={() => remove(b)} disabled={busy} />
          </Card>
        );
      })}
    </Screen>
  );
}

const styles = StyleSheet.create({
  day: { width: 64, paddingVertical: space(2.5), borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', alignItems: 'center' },
  dayActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayBlocked: { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
  dayWeek: { fontSize: 12, color: colors.muted, fontWeight: '600', textTransform: 'capitalize' },
  dayNum: { fontSize: 20, fontWeight: '800', color: colors.text, marginVertical: 2 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: space(3) },
  holidayRow: { flexDirection: 'row', alignItems: 'center', gap: space(3), paddingVertical: space(3) },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
});
