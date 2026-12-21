import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { api } from '../../api';
import { HBarChart, VBarChart } from '../../components/premium/BarChart';
import { PlanGate } from '../../components/PlanGate';
import { Card, ErrorText, Loading, Muted, Screen, SectionTitle } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import { formatBRL } from '../../lib/plans';
import { monthLabel, peaks, shiftMonth, WEEKDAY_NAMES, type MonthlyReport } from '../../lib/reports';
import { colors, space } from '../../theme';

export default function RelatoriosScreen() {
  return (
    <PlanGate feature="relatorios" title="Relatórios mensais">
      <Relatorios />
    </PlanGate>
  );
}

const pct = (v: number) => `${Math.round(v * 100)}%`;

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function thisMonth() {
  const now = new Date();
  return { year: now.getFullYear(), month: now.getMonth() };
}

function Relatorios() {
  const { business } = useMyBusiness();
  const [ym, setYm] = useState(thisMonth);
  const { year, month } = ym;
  const [report, setReport] = useState<MonthlyReport | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!business) return;
    try {
      setReport(await api.getMonthlyReport(business.id, year, month));
      setError('');
    } catch (e: any) {
      setError(e.message);
    }
  }, [business, year, month]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const isCurrent = year === thisMonth().year && month === thisMonth().month;
  const go = (d: number) => {
    setReport(null);
    setYm(shiftMonth(year, month, d));
  };

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: space(3) }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Mês anterior" onPress={() => go(-1)} style={{ padding: space(2) }}>
          <Ionicons name="chevron-back" size={24} color={colors.primary} />
        </Pressable>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{capitalize(monthLabel(year, month))}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Próximo mês"
          disabled={isCurrent}
          onPress={() => go(1)}
          style={{ padding: space(2), opacity: isCurrent ? 0.3 : 1 }}
        >
          <Ionicons name="chevron-forward" size={24} color={colors.primary} />
        </Pressable>
      </View>
      <ErrorText>{error}</ErrorText>
      {!report ? (error ? null : <Loading />) : <ReportView r={report} partial={isCurrent} />}
    </Screen>
  );
}

function Stat({ label, value, hint, tone }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <Card style={{ flexBasis: '47%', flexGrow: 1, marginBottom: 0 }}>
      <Muted>{label}</Muted>
      <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 24, fontWeight: '800', color: tone ?? colors.text, marginTop: 2 }}>{value}</Text>
      {hint ? <Muted style={{ fontSize: 12 }}>{hint}</Muted> : null}
    </Card>
  );
}

function ReportView({ r, partial }: { r: MonthlyReport; partial: boolean }) {
  if (!r.total) return <Muted>Nenhum agendamento neste mês.</Muted>;
  const wdPeaks = new Set(peaks(r.byWeekday));
  // Mostra só a faixa de horas com movimento (ex.: 8h às 19h).
  const used = r.byHour.map((v, h) => (v ? h : -1)).filter((h) => h >= 0);
  const hours = used.length ? Array.from({ length: used[used.length - 1] - used[0] + 1 }, (_, i) => used[0] + i) : [];
  const hourPeaks = new Set(peaks(r.byHour));
  const busiestDays = [...wdPeaks].map((i) => WEEKDAY_NAMES[i].toLowerCase()).join(' e ');
  const busiestHours = [...hourPeaks].map((h) => `${h}h`).join(', ');

  return (
    <>
      {partial ? <Muted style={{ marginBottom: space(3) }}>Mês em andamento: os números mudam até o fim do mês.</Muted> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(3) }}>
        <Stat label="Agendamentos" value={String(r.total)} hint={`${r.completed} concluído(s) · ${r.open} em aberto`} />
        <Stat label="Faturamento estimado" value={formatBRL(r.revenueCents)} hint="Soma dos concluídos" tone={colors.success} />
        <Stat label="Faltas" value={String(r.noShows)} hint={`Taxa de faltas: ${pct(r.noShowRate)}`} tone={r.noShowRate > 0.1 ? colors.danger : colors.text} />
        <Stat label="Cancelamentos" value={String(r.cancelled)} hint={`${pct(r.cancelled / r.total)} dos agendamentos`} />
      </View>
      <Muted style={{ marginTop: space(3) }}>{r.uniqueClients} cliente(s) diferente(s) atendido(s).</Muted>

      <SectionTitle>Serviços mais procurados</SectionTitle>
      <Card>
        {r.topServices.length ? (
          <HBarChart items={r.topServices.slice(0, 6).map((s) => ({ label: s.label, value: s.count, highlight: s.count === r.topServices[0].count }))} />
        ) : (
          <Muted>Sem dados.</Muted>
        )}
      </Card>

      <SectionTitle>Dias da semana mais cheios</SectionTitle>
      <Card>
        {busiestDays ? <Muted style={{ marginBottom: space(3) }}>Mais movimento: {busiestDays}.</Muted> : null}
        <HBarChart items={[1, 2, 3, 4, 5, 6, 0].map((d) => ({ label: WEEKDAY_NAMES[d], value: r.byWeekday[d], highlight: wdPeaks.has(d) }))} />
      </Card>

      <SectionTitle>Horários mais cheios</SectionTitle>
      <Card>
        {busiestHours ? <Muted style={{ marginBottom: space(3) }}>Pico: {busiestHours}.</Muted> : null}
        <VBarChart items={hours.map((h) => ({ label: `${h}h`, value: r.byHour[h], highlight: hourPeaks.has(h) }))} />
      </Card>
      <Muted style={{ fontSize: 12 }}>Dias e horários não contam agendamentos cancelados.</Muted>
    </>
  );
}
