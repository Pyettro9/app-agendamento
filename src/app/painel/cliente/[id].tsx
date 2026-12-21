// Plano Profissional: ficha do cliente com observações e histórico de atendimentos.
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Linking, Text } from 'react-native';
import { api } from '../../../api';
import { AppointmentCard } from '../../../components/AppointmentCard';
import { PlanGate, UpgradeCard } from '../../../components/PlanGate';
import { Button, Card, Empty, ErrorText, Field, Loading, Muted, Row, Screen, SectionTitle } from '../../../components/ui';
import { useMyBusiness } from '../../../context/BusinessContext';
import { whatsappLink } from '../../../lib/format';
import type { Appointment, Client } from '../../../lib/types';
import { colors, space } from '../../../theme';

export default function ClienteScreen() {
  return (
    <PlanGate feature="clientes" title="Cadastro de clientes">
      <Cliente />
    </PlanGate>
  );
}

function Cliente() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { business, can } = useMyBusiness();
  const [client, setClient] = useState<Client | null | undefined>(undefined);
  const [history, setHistory] = useState<Appointment[]>([]);
  const [proNames, setProNames] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ name: '', phone: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [now] = useState(() => Date.now());

  const load = useCallback(async () => {
    if (!id || !business) return;
    setClient(undefined);
    setMsg('');
    setError('');
    try {
      const [c, h, pros] = await Promise.all([
        api.getClient(id),
        can('historico') ? api.listClientAppointments(id) : Promise.resolve([]),
        api.listProfessionals(business.id, true),
      ]);
      setClient(c);
      setHistory(h);
      setProNames(Object.fromEntries(pros.map((p) => [p.id, p.name])));
      if (c) setForm({ name: c.name, phone: c.phone ?? '', notes: c.notes });
    } catch (e: any) {
      setError(e.message);
      setClient(null);
    }
  }, [id, business, can]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const back = <Button title="‹ Voltar para clientes" variant="ghost" small style={{ alignSelf: 'flex-start', marginBottom: space(2) }} onPress={() => router.navigate('/painel/clientes')} />;

  if (client === undefined) return <Loading />;
  if (!client || !business) {
    return (
      <Screen>
        {back}
        <Empty title="Cliente não encontrado" />
      </Screen>
    );
  }

  const save = async () => {
    setError('');
    setMsg('');
    if (form.name.trim().length < 2) return setError('Informe o nome do cliente.');
    setSaving(true);
    try {
      const c = await api.saveClient(business.id, { id: client.id, name: form.name, phone: form.phone || null, notes: form.notes });
      setClient(c);
      setMsg('Salvo!');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const done = history.filter((a) => a.status === 'completed').length;
  const missed = history.filter((a) => a.status === 'no_show').length;
  const upcoming = history.filter((a) => ['pending', 'confirmed'].includes(a.status) && new Date(a.starts_at).getTime() > now).length;

  return (
    <Screen>
      {back}
      <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }}>{client.name || 'Sem nome'}</Text>
      <Muted>{client.profile_id ? 'Agenda pelo app' : 'Cadastrado por você'}</Muted>
      {client.phone ? (
        <Button
          title="Chamar no WhatsApp"
          small
          variant="outline"
          style={{ alignSelf: 'flex-start', marginTop: space(3) }}
          onPress={() => Linking.openURL(whatsappLink(client.phone!, `Olá ${client.name}, aqui é da ${business.name}.`))}
        />
      ) : null}

      <SectionTitle>Dados e observações</SectionTitle>
      <Field label="Nome *" value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />
      <Field label="Telefone / WhatsApp" value={form.phone} onChangeText={(v) => setForm({ ...form, phone: v })} keyboardType="phone-pad" />
      <Field label="Observações" value={form.notes} onChangeText={(v) => setForm({ ...form, notes: v })} multiline placeholder="Preferências, alergias, convênio..." maxLength={1000} />
      <ErrorText>{error}</ErrorText>
      {msg ? <Text style={{ color: colors.success, fontWeight: '700', marginBottom: space(2) }}>{msg}</Text> : null}
      <Button title="Salvar" onPress={save} loading={saving} />

      <SectionTitle>Histórico de atendimentos</SectionTitle>
      {!can('historico') ? (
        <UpgradeCard feature="historico" title="Histórico de atendimentos" />
      ) : history.length === 0 ? (
        <Muted>Nenhum atendimento ainda.</Muted>
      ) : (
        <>
          <Card>
            <Row style={{ justifyContent: 'space-around' }}>
              <Stat n={done} label="Compareceu" color={colors.success} />
              <Stat n={missed} label="Faltou" color={colors.danger} />
              <Stat n={upcoming} label="Próximos" color={colors.primary} />
            </Row>
          </Card>
          {history.map((a) => (
            <AppointmentCard key={a.id} a={a} title={(a.professional_id && proNames[a.professional_id]) || 'Atendimento'} />
          ))}
        </>
      )}
    </Screen>
  );
}

function Stat({ n, label, color }: { n: number; label: string; color: string }) {
  return (
    <Text style={{ textAlign: 'center', color: colors.muted, fontSize: 13 }}>
      <Text style={{ fontSize: 22, fontWeight: '800', color }}>{n}</Text>
      {'\n'}
      {label}
    </Text>
  );
}
