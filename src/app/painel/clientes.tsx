// Plano Profissional: cadastro de clientes da empresa, com busca.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text } from 'react-native';
import { api } from '../../api';
import { PlanGate } from '../../components/PlanGate';
import { Avatar, Button, Card, Empty, ErrorText, Field, Loading, Muted, Row, Screen, SectionTitle } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import type { Client } from '../../lib/types';
import { colors, space } from '../../theme';

export default function ClientesScreen() {
  return (
    <PlanGate feature="clientes" title="Cadastro de clientes" description="Guarde nome, telefone e observações de cada cliente e veja o histórico de atendimentos.">
      <Clientes />
    </PlanGate>
  );
}

type Draft = { name: string; phone: string; notes: string };

function Clientes() {
  const { business, loading } = useMyBusiness();
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<Client[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!business) return;
    try {
      setItems(await api.listClients(business.id, search));
      setError('');
    } catch (e: any) {
      setError(e.message);
      setItems([]);
    }
  }, [business, search]);

  // Busca enquanto digita (com uma pequena espera).
  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load]);

  useFocusEffect(
    useCallback(() => {
      load();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [business]),
  );

  if (loading) return <Loading />;
  if (!business) {
    return <Empty title="Cadastre sua empresa primeiro" action={<Button title="Configurar empresa" onPress={() => router.push('/painel/perfil')} />} />;
  }

  const save = async () => {
    if (!draft) return;
    setError('');
    if (draft.name.trim().length < 2) return setError('Informe o nome do cliente.');
    setSaving(true);
    try {
      const c = await api.saveClient(business.id, { name: draft.name, phone: draft.phone || null, notes: draft.notes });
      setDraft(null);
      router.push(`/painel/cliente/${c.id}`);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      {draft ? (
        <Card>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: space(3) }}>Novo cliente</Text>
          <Field label="Nome *" value={draft.name} onChangeText={(v) => setDraft({ ...draft, name: v })} placeholder="Nome completo" />
          <Field label="Telefone / WhatsApp" value={draft.phone} onChangeText={(v) => setDraft({ ...draft, phone: v })} keyboardType="phone-pad" placeholder="(11) 99999-9999" />
          <Field label="Observações" value={draft.notes} onChangeText={(v) => setDraft({ ...draft, notes: v })} multiline placeholder="Preferências, alergias, convênio..." maxLength={1000} />
          <ErrorText>{error}</ErrorText>
          <Row>
            <Button title="Salvar" onPress={save} loading={saving} style={{ flex: 1 }} />
            <Button title="Cancelar" variant="ghost" onPress={() => setDraft(null)} style={{ flex: 1 }} />
          </Row>
        </Card>
      ) : (
        <Button title="+ Novo cliente" onPress={() => setDraft({ name: '', phone: '', notes: '' })} />
      )}

      <SectionTitle>Clientes</SectionTitle>
      <Field label="Buscar" value={search} onChangeText={setSearch} placeholder="Nome ou telefone" autoCorrect={false} />
      {!draft ? <ErrorText>{error}</ErrorText> : null}
      {!items ? (
        <Loading />
      ) : items.length === 0 ? (
        <Muted>{search ? 'Nenhum cliente encontrado.' : 'Os clientes entram aqui automaticamente quando agendam. Você também pode cadastrar manualmente.'}</Muted>
      ) : (
        items.map((c) => (
          <Card key={c.id} onPress={() => router.push(`/painel/cliente/${c.id}`)}>
            <Row>
              <Avatar name={c.name || '?'} size={40} />
              <Row style={{ flex: 1, justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text, flexShrink: 1 }}>{c.name || 'Sem nome'}</Text>
                <Text style={{ color: colors.muted, fontSize: 18 }}>›</Text>
              </Row>
            </Row>
            {c.phone || c.notes ? (
              <Muted style={{ marginTop: space(1) }} >
                {[c.phone, c.notes].filter(Boolean).join(' · ')}
              </Muted>
            ) : null}
          </Card>
        ))
      )}
    </Screen>
  );
}
