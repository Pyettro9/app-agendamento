import { useState } from 'react';
import { Platform } from 'react-native';
import { api } from '../../api';
import { PlanGate } from '../../components/PlanGate';
import { Button, Card, Chip, ErrorText, Muted, Row, Screen, SectionTitle, Subtitle, Title } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import { saveTextFile } from '../../lib/exportFile';
import { addDays, startOfDay } from '../../lib/format';
import { appointmentsCsv, clientsCsv, csvFileName, monthRange } from '../../lib/reports';
import { space } from '../../theme';

export default function ExportarScreen() {
  return (
    <PlanGate feature="exportar" title="Exportar planilha">
      <Exportar />
    </PlanGate>
  );
}

type Period = { id: string; label: string; range: () => { from: Date; to: Date } };

const PERIODS: Period[] = [
  { id: 'mes', label: 'Este mês', range: () => monthRange(new Date().getFullYear(), new Date().getMonth()) },
  { id: 'anterior', label: 'Mês passado', range: () => monthRange(new Date().getFullYear(), new Date().getMonth() - 1) },
  { id: '3m', label: 'Últimos 3 meses', range: () => ({ from: addDays(startOfDay(new Date()), -90), to: addDays(startOfDay(new Date()), 1) }) },
  { id: 'prox', label: 'Próximos 30 dias', range: () => ({ from: startOfDay(new Date()), to: addDays(startOfDay(new Date()), 31) }) },
  { id: 'ano', label: 'Últimos 12 meses', range: () => ({ from: addDays(startOfDay(new Date()), -365), to: addDays(startOfDay(new Date()), 1) }) },
];

function Exportar() {
  const { business } = useMyBusiness();
  const [period, setPeriod] = useState(PERIODS[0]);
  const [busy, setBusy] = useState<'agenda' | 'clientes' | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState('');
  if (!business) return null;

  const run = async (kind: 'agenda' | 'clientes') => {
    setBusy(kind);
    setError('');
    setDone('');
    try {
      if (kind === 'agenda') {
        const { from, to } = period.range();
        const list = await api.listPremiumAppointments(business.id, from, to, 'exportar');
        const name = csvFileName('agenda', from, addDays(to, -1));
        await saveTextFile(name, appointmentsCsv(list));
        setDone(`${name}: ${list.length} agendamento(s).`);
      } else {
        const clients = await api.listClientSummaries(business.id);
        const name = csvFileName('clientes');
        await saveTextFile(name, clientsCsv(clients));
        setDone(`${name}: ${clients.length} cliente(s).`);
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  };

  const verb = Platform.OS === 'web' ? 'Baixar' : 'Compartilhar';

  return (
    <Screen>
      <Title>Exportar planilha</Title>
      <Subtitle>
        Arquivos CSV que abrem direto no Excel ou no Google Planilhas, com acentos e colunas certinhos.
        {Platform.OS === 'web' ? '' : ' Você escolhe onde salvar ou para quem mandar.'}
      </Subtitle>

      <SectionTitle>Agenda</SectionTitle>
      <Card>
        <Muted style={{ marginBottom: space(3) }}>Data, horário, cliente, telefone, serviço, situação e valor de cada agendamento.</Muted>
        <Row style={{ flexWrap: 'wrap' }}>
          {PERIODS.map((p) => (
            <Chip key={p.id} label={p.label} active={p.id === period.id} onPress={() => setPeriod(p)} />
          ))}
        </Row>
        <Button title={`${verb} agenda (CSV)`} loading={busy === 'agenda'} disabled={!!busy} style={{ marginTop: space(2) }} onPress={() => run('agenda')} />
      </Card>

      <SectionTitle>Clientes</SectionTitle>
      <Card>
        <Muted style={{ marginBottom: space(3) }}>
          Todos que já agendaram (agrupados pelo telefone): atendimentos, faltas, último atendimento, próximo horário e total gasto.
        </Muted>
        <Button title={`${verb} clientes (CSV)`} loading={busy === 'clientes'} disabled={!!busy} onPress={() => run('clientes')} />
      </Card>

      <ErrorText>{error}</ErrorText>
      {done ? <Muted>✓ {done}</Muted> : null}
    </Screen>
  );
}
