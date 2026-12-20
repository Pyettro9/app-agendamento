import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../../api';
import { Button, Card, Chip, Empty, ErrorText, Field, Loading, Muted, Row, Screen, SectionTitle } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import { confirmAsync } from '../../lib/dialog';
import { formatDuration, formatPrice, parsePrice } from '../../lib/format';
import type { Service } from '../../lib/types';
import { colors, space } from '../../theme';

type Draft = { id?: string; name: string; description: string; duration: number; price: string };
const NEW: Draft = { name: '', description: '', duration: 30, price: '' };
const DURATIONS = [15, 20, 30, 40, 45, 60, 90, 120];

export default function Servicos() {
  const { business, loading } = useMyBusiness();
  const [items, setItems] = useState<Service[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (business) setItems(await api.listServices(business.id));
  }, [business]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <Loading />;
  if (!business) {
    return <Empty title="Cadastre sua empresa primeiro" action={<Button title="Configurar empresa" onPress={() => router.push('/painel/perfil')} />} />;
  }
  if (!items) return <Loading />;

  const save = async () => {
    if (!draft) return;
    setError('');
    if (draft.name.trim().length < 2) return setError('Informe o nome do serviço.');
    if (draft.duration < 5 || draft.duration > 600) return setError('Duração inválida.');
    setSaving(true);
    try {
      await api.saveService(business.id, {
        id: draft.id,
        name: draft.name.trim(),
        description: draft.description.trim(),
        duration_min: draft.duration,
        price_cents: parsePrice(draft.price),
        active: true,
      });
      setDraft(null);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (s: Service) => {
    if (!(await confirmAsync('Remover serviço?', s.name, 'Remover'))) return;
    await api.deleteService(s.id);
    load();
  };

  return (
    <Screen>
      {draft ? (
        <Card>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: space(3) }}>{draft.id ? 'Editar serviço' : 'Novo serviço'}</Text>
          <Field label="Nome *" value={draft.name} onChangeText={(v) => setDraft({ ...draft, name: v })} placeholder="Ex.: Corte masculino, Consulta, Primeira reunião" />
          <Field label="Descrição" value={draft.description} onChangeText={(v) => setDraft({ ...draft, description: v })} placeholder="Opcional" />
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: space(2) }}>Duração</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            {DURATIONS.map((d) => (
              <Chip key={d} label={formatDuration(d)} active={draft.duration === d} onPress={() => setDraft({ ...draft, duration: d })} />
            ))}
          </View>
          <Field
            label="Preço (R$)"
            value={draft.price}
            onChangeText={(v) => setDraft({ ...draft, price: v })}
            keyboardType="decimal-pad"
            placeholder="Ex.: 45,00 — deixe vazio para 'Consultar'"
          />
          <ErrorText>{error}</ErrorText>
          <Row>
            <Button title="Salvar" onPress={save} loading={saving} style={{ flex: 1 }} />
            <Button title="Cancelar" variant="ghost" onPress={() => setDraft(null)} style={{ flex: 1 }} />
          </Row>
        </Card>
      ) : (
        <Button title="+ Adicionar serviço" onPress={() => setDraft(NEW)} />
      )}

      <SectionTitle>Seus serviços</SectionTitle>
      {items.length === 0 ? (
        <Muted>Nenhum serviço ainda. Os clientes só conseguem agendar depois que você cadastrar pelo menos um.</Muted>
      ) : (
        items.map((s) => (
          <Card key={s.id}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{s.name}</Text>
            <Muted>
              {formatDuration(s.duration_min)} · {formatPrice(s.price_cents)}
            </Muted>
            <Row style={{ marginTop: space(2) }}>
              <Button
                title="Editar"
                small
                variant="outline"
                onPress={() =>
                  setDraft({
                    id: s.id,
                    name: s.name,
                    description: s.description,
                    duration: s.duration_min,
                    price: s.price_cents == null ? '' : (s.price_cents / 100).toFixed(2).replace('.', ','),
                  })
                }
              />
              <Button title="Remover" small variant="danger" onPress={() => remove(s)} />
            </Row>
          </Card>
        ))
      )}
    </Screen>
  );
}
