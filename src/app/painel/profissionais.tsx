// Plano Profissional: cadastro de profissionais, cada um com sua agenda.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../../api';
import { UpgradeCard } from '../../components/PlanGate';
import { Badge, Button, Card, Chip, Empty, ErrorText, Field, Loading, Muted, Row, Screen, SectionTitle, SwitchRow } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import { PLANS } from '../../lib/plans';
import type { Professional, Service } from '../../lib/types';
import { colors, space } from '../../theme';

type Draft = { id?: string; name: string; active: boolean; serviceIds: string[] | null };
const NEW: Draft = { name: '', active: true, serviceIds: null };

export default function Profissionais() {
  const { business, loading, plan, can } = useMyBusiness();
  const [items, setItems] = useState<Professional[] | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!business) return;
    try {
      const [p, s] = await Promise.all([api.listProfessionals(business.id, true), api.listServices(business.id)]);
      setItems(p);
      setServices(s);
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

  if (loading) return <Loading />;
  if (!business) {
    return <Empty title="Cadastre sua empresa primeiro" action={<Button title="Configurar empresa" onPress={() => router.push('/painel/perfil')} />} />;
  }
  if (!items) return <Loading />;

  const max = plan ? PLANS[plan].maxProfessionals : 1;
  const activeCount = items.filter((p) => p.active).length;
  const atLimit = max != null && activeCount >= max;

  const save = async (d: Draft) => {
    setError('');
    if (d.name.trim().length < 2) return setError('Informe o nome do profissional.');
    setSaving(true);
    try {
      await api.saveProfessional(business.id, {
        id: d.id,
        name: d.name.trim(),
        active: d.active,
        service_ids: d.serviceIds && d.serviceIds.length ? d.serviceIds : null,
      });
      setDraft(null);
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (p: Professional) => {
    setError('');
    try {
      await api.saveProfessional(business.id, { id: p.id, name: p.name, active: !p.active, service_ids: p.service_ids });
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const toggleService = (id: string) => {
    if (!draft) return;
    const cur = draft.serviceIds ?? [];
    const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
    setDraft({ ...draft, serviceIds: next.length ? next : null });
  };

  const serviceNames = (p: Professional) =>
    !p.service_ids?.length ? 'Todos os serviços' : services.filter((s) => p.service_ids!.includes(s.id)).map((s) => s.name).join(', ') || 'Nenhum serviço ativo';

  return (
    <Screen>
      <Muted>
        Cada profissional tem a própria agenda: dois clientes podem marcar o mesmo horário com profissionais diferentes.
        {max == null ? ' Seu plano permite profissionais ilimitados.' : ` Seu plano permite até ${max} ativo(s) — você tem ${activeCount}.`}
      </Muted>
      <View style={{ height: space(3) }} />

      {draft ? (
        <Card>
          <Text style={{ fontSize: 18, fontWeight: '800', color: colors.text, marginBottom: space(3) }}>{draft.id ? 'Editar profissional' : 'Novo profissional'}</Text>
          <Field label="Nome *" value={draft.name} onChangeText={(v) => setDraft({ ...draft, name: v })} placeholder="Ex.: Dra. Ana, João" maxLength={80} />
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: space(2) }}>Serviços que atende</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
            <Chip label="Todos" active={!draft.serviceIds} onPress={() => setDraft({ ...draft, serviceIds: null })} />
            {services.map((s) => (
              <Chip key={s.id} label={s.name} active={!!draft.serviceIds?.includes(s.id)} onPress={() => toggleService(s.id)} />
            ))}
          </View>
          {draft.id ? <SwitchRow label="Ativo" description="Profissionais inativos não recebem agendamentos." value={draft.active} onValueChange={(v) => setDraft({ ...draft, active: v })} /> : null}
          <ErrorText>{error}</ErrorText>
          <Row>
            <Button title="Salvar" onPress={() => save(draft)} loading={saving} style={{ flex: 1 }} />
            <Button title="Cancelar" variant="ghost" onPress={() => setDraft(null)} style={{ flex: 1 }} />
          </Row>
        </Card>
      ) : atLimit && !can('varios_profissionais') ? (
        <UpgradeCard feature="varios_profissionais" title="Vários profissionais" description="Cadastre até 3 profissionais, cada um com sua agenda, no plano Profissional." hasPlan={!!plan} />
      ) : atLimit ? (
        <Card style={{ backgroundColor: colors.warningSoft, borderColor: colors.warningSoft }}>
          <Text style={{ color: colors.warning, fontWeight: '700' }}>Você atingiu o limite de {max} profissionais ativos do seu plano.</Text>
          <Button title="Ver planos" small variant="outline" style={{ marginTop: space(2), alignSelf: 'flex-start' }} onPress={() => router.push('/painel/assinatura')} />
        </Card>
      ) : (
        <Button title="+ Adicionar profissional" onPress={() => setDraft(NEW)} />
      )}
      {!draft ? <ErrorText>{error}</ErrorText> : null}

      <SectionTitle>Equipe</SectionTitle>
      {items.length === 0 ? (
        <Muted>Nenhum profissional cadastrado.</Muted>
      ) : (
        items.map((p) => (
          <Card key={p.id} style={!p.active ? { opacity: 0.6 } : undefined}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text, flex: 1 }}>{p.name}</Text>
              <Badge label={p.active ? 'Ativo' : 'Inativo'} tone={p.active ? 'success' : 'neutral'} />
            </Row>
            <Muted>{serviceNames(p)}</Muted>
            <Row style={{ marginTop: space(2) }}>
              <Button title="Editar" small variant="outline" onPress={() => setDraft({ id: p.id, name: p.name, active: p.active, serviceIds: p.service_ids?.length ? p.service_ids : null })} />
              <Button title={p.active ? 'Desativar' : 'Reativar'} small variant={p.active ? 'danger' : 'ghost'} onPress={() => toggleActive(p)} />
            </Row>
          </Card>
        ))
      )}
    </Screen>
  );
}
