import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../../api';
import { AccountPanel } from '../../components/AccountPanel';
import { MapView } from '../../components/map/MapView';
import { Button, Card, Chip, ErrorText, Field, Loading, Muted, Row, Screen, SectionTitle, SwitchRow } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { useMyBusiness } from '../../context/BusinessContext';
import { defaultHours } from '../../lib/availability';
import { geocodeAddress } from '../../lib/geo';
import type { BusinessInput, Category } from '../../lib/types';
import { colors, space } from '../../theme';

const EMPTY: BusinessInput = {
  name: '',
  description: '',
  category_id: null,
  phone: '',
  whatsapp: '',
  address: '',
  city: '',
  state: '',
  lat: null,
  lng: null,
  logo_url: null,
  requires_confirmation: false,
  slot_interval_min: 30,
  is_published: true,
};

/** Caminho de ids da raiz até a categoria (para preencher os seletores). */
function pathTo(id: number | null, cats: Category[]): number[] {
  const out: number[] = [];
  let cur = cats.find((c) => c.id === id);
  while (cur) {
    out.unshift(cur.id);
    cur = cats.find((c) => c.id === cur!.parent_id);
  }
  return out;
}

export default function PerfilEmpresa() {
  const { categories } = useApp();
  const { business, loading, reload } = useMyBusiness();
  const [form, setForm] = useState<BusinessInput>(EMPTY);
  const [path, setPath] = useState<number[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (business) {
      const { id: _i, owner_id: _o, ...rest } = business;
      setForm({ ...rest, phone: rest.phone ?? '', whatsapp: rest.whatsapp ?? '' });
      setPath(pathTo(business.category_id, categories));
    }
  }, [business, categories]);

  const set = <K extends keyof BusinessInput>(k: K, v: BusinessInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  // Níveis de categoria: [raízes], [filhos do escolhido], [netos]...
  const levels = useMemo(() => {
    const out: Category[][] = [categories.filter((c) => c.parent_id === null)];
    for (const id of path) {
      const kids = categories.filter((c) => c.parent_id === id);
      if (kids.length) out.push(kids);
    }
    return out;
  }, [categories, path]);

  const pick = (level: number, id: number) => {
    const next = [...path.slice(0, level), id];
    setPath(next);
    set('category_id', id);
  };

  if (loading) return <Loading />;

  const save = async () => {
    setError('');
    setMsg('');
    if (form.name.trim().length < 2) return setError('Informe o nome da empresa.');
    if (!form.category_id) return setError('Escolha a categoria da empresa.');
    if (!form.city.trim()) return setError('Informe a cidade.');
    setSaving(true);
    try {
      let { lat, lng } = form;
      const addrChanged =
        !business || business.address !== form.address || business.city !== form.city || business.state !== form.state || lat == null;
      if (addrChanged && form.address.trim()) {
        const geo = await geocodeAddress(form.address, form.city, form.state);
        if (geo) ({ lat, lng } = geo);
        else setMsg('Não encontramos o endereço no mapa. Confira rua, número e cidade.');
      }
      const saved = await api.saveMyBusiness({
        ...form,
        name: form.name.trim(),
        city: form.city.trim(),
        state: form.state.trim().toUpperCase(),
        phone: form.phone?.trim() || null,
        whatsapp: form.whatsapp?.trim() || null,
        lat,
        lng,
      });
      if (!business) await api.saveHours(saved.id, defaultHours());
      await reload();
      setMsg((m) => m || (business ? 'Alterações salvas.' : 'Empresa criada! Agora cadastre seus serviços e confira os horários.'));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Screen>
      <SectionTitle>Dados da empresa</SectionTitle>
      <Field label="Nome da empresa *" value={form.name} onChangeText={(v) => set('name', v)} placeholder="Ex.: Barbearia do João, Clínica Saúde, Silva Advocacia" />
      <Field label="Descrição" value={form.description} onChangeText={(v) => set('description', v)} multiline placeholder="Conte o que você oferece, diferenciais, convênios..." maxLength={600} />

      <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text, marginBottom: space(2) }}>Categoria *</Text>
      {levels.map((opts, level) => (
        <View key={level} style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: space(1) }}>
          {opts.map((c) => (
            <Chip key={c.id} label={`${c.icon ? c.icon + ' ' : ''}${c.name}`} active={path[level] === c.id} onPress={() => pick(level, c.id)} />
          ))}
        </View>
      ))}
      <Muted style={{ marginBottom: space(4) }}>Escolha o mais específico possível (ex.: Saúde › Médicos › Urologista) — é assim que os clientes encontram você.</Muted>

      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field label="Telefone" value={form.phone ?? ''} onChangeText={(v) => set('phone', v)} keyboardType="phone-pad" />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="WhatsApp" value={form.whatsapp ?? ''} onChangeText={(v) => set('whatsapp', v)} keyboardType="phone-pad" />
        </View>
      </Row>

      <SectionTitle>Endereço</SectionTitle>
      <Field label="Rua, número e bairro" value={form.address} onChangeText={(v) => set('address', v)} placeholder="Rua das Flores, 123 - Centro" />
      <Row style={{ alignItems: 'flex-start' }}>
        <View style={{ flex: 3 }}>
          <Field label="Cidade *" value={form.city} onChangeText={(v) => set('city', v)} />
        </View>
        <View style={{ flex: 1 }}>
          <Field label="UF" value={form.state} onChangeText={(v) => set('state', v)} maxLength={2} autoCapitalize="characters" />
        </View>
      </Row>
      {form.lat != null && form.lng != null ? (
        <MapView markers={[{ id: 'me', lat: form.lat, lng: form.lng, title: form.name || 'Sua empresa' }]} height={200} />
      ) : (
        <Muted>O mapa aparece depois que você salvar o endereço.</Muted>
      )}

      <SectionTitle>Como funcionam os agendamentos</SectionTitle>
      <Card>
        <SwitchRow
          label="Eu quero confirmar cada agendamento"
          description={
            form.requires_confirmation
              ? 'Ligado: o cliente agenda e fica "aguardando confirmação" até você aceitar ou recusar.'
              : 'Desligado: o cliente agenda e o horário já fica confirmado, sem precisar de nada.'
          }
          value={form.requires_confirmation}
          onValueChange={(v) => set('requires_confirmation', v)}
        />
        <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text, marginTop: space(3), marginBottom: space(2) }}>Intervalo entre horários</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {[10, 15, 20, 30, 45, 60].map((m) => (
            <Chip key={m} label={`${m} min`} active={form.slot_interval_min === m} onPress={() => set('slot_interval_min', m)} />
          ))}
        </View>
        <Muted>Ex.: com 30 min, os horários oferecidos são 09:00, 09:30, 10:00...</Muted>
        <SwitchRow
          label="Empresa publicada"
          description="Quando desligado, sua empresa não aparece nas buscas (útil em férias)."
          value={form.is_published}
          onValueChange={(v) => set('is_published', v)}
        />
      </Card>

      <ErrorText>{error}</ErrorText>
      {msg ? <Text style={{ color: colors.success, marginBottom: space(3), fontWeight: '600' }}>{msg}</Text> : null}
      <Button title={business ? 'Salvar alterações' : 'Criar minha empresa'} onPress={save} loading={saving} />

      <AccountPanel />
    </Screen>
  );
}
