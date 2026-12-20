import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { api } from '../../api';
import { Button, Card, Empty, ErrorText, Field, Loading, Muted, Row, Screen, SwitchRow } from '../../components/ui';
import { useMyBusiness } from '../../context/BusinessContext';
import { defaultHours, isValidTime, toMinutes, WEEKDAYS } from '../../lib/availability';
import type { BusinessHours } from '../../lib/types';
import { colors, space } from '../../theme';

const ORDER = [1, 2, 3, 4, 5, 6, 0];

function validate(h: BusinessHours): string | null {
  if (h.closed) return null;
  if (!h.opens || !h.closes || !isValidTime(h.opens) || !isValidTime(h.closes)) return 'use o formato 09:00';
  if (toMinutes(h.opens) >= toMinutes(h.closes)) return 'a abertura deve ser antes do fechamento';
  const hasBreak = !!(h.break_start || h.break_end);
  if (hasBreak) {
    if (!h.break_start || !h.break_end || !isValidTime(h.break_start) || !isValidTime(h.break_end)) return 'preencha início e fim do intervalo (ex.: 12:00 e 13:00)';
    if (toMinutes(h.break_start) >= toMinutes(h.break_end)) return 'o intervalo deve começar antes de terminar';
  }
  return null;
}

export default function Horarios() {
  const { business, loading } = useMyBusiness();
  const [hours, setHours] = useState<BusinessHours[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  useEffect(() => {
    if (!business) return;
    api.getHours(business.id).then((h) => {
      const base = defaultHours();
      setHours(base.map((d) => h.find((x) => x.weekday === d.weekday) ?? d));
    });
  }, [business]);

  if (loading) return <Loading />;
  if (!business) return <Empty title="Cadastre sua empresa primeiro" action={<Button title="Configurar empresa" onPress={() => router.push('/painel/perfil')} />} />;
  if (!hours) return <Loading />;

  const update = (weekday: number, patch: Partial<BusinessHours>) => {
    setMsg('');
    setHours((hs) => hs!.map((h) => (h.weekday === weekday ? { ...h, ...patch } : h)));
  };

  const save = async () => {
    setError('');
    setMsg('');
    for (const h of hours) {
      const err = validate(h);
      if (err) return setError(`${WEEKDAYS[h.weekday]}: ${err}.`);
    }
    setSaving(true);
    try {
      await api.saveHours(
        business.id,
        hours.map((h) => ({ ...h, break_start: h.break_start || null, break_end: h.break_end || null })),
      );
      setMsg('Horários salvos.');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const copyMonday = () => {
    const mon = hours.find((h) => h.weekday === 1)!;
    setHours(hours.map((h) => (h.weekday >= 2 && h.weekday <= 5 ? { ...mon, weekday: h.weekday } : h)));
  };

  return (
    <Screen>
      <Muted style={{ marginBottom: space(3) }}>Os clientes só veem horários livres dentro do expediente. Use o formato 24h (ex.: 08:30).</Muted>
      <Button title="Copiar segunda para terça a sexta" variant="ghost" small onPress={copyMonday} style={{ alignSelf: 'flex-start', marginBottom: space(2) }} />
      {ORDER.map((d) => {
        const h = hours.find((x) => x.weekday === d)!;
        return (
          <Card key={d}>
            <SwitchRow
              label={WEEKDAYS[d]}
              description={h.closed ? 'Fechado' : undefined}
              value={!h.closed}
              onValueChange={(open) => update(d, open ? { closed: false, opens: h.opens ?? '09:00', closes: h.closes ?? '18:00' } : { closed: true })}
            />
            {!h.closed ? (
              <>
                <Row style={{ alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Field label="Abre" value={h.opens ?? ''} onChangeText={(v) => update(d, { opens: v })} placeholder="09:00" maxLength={5} keyboardType="numbers-and-punctuation" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="Fecha" value={h.closes ?? ''} onChangeText={(v) => update(d, { closes: v })} placeholder="18:00" maxLength={5} keyboardType="numbers-and-punctuation" />
                  </View>
                </Row>
                <Text style={{ color: colors.muted, fontSize: 13, marginBottom: space(1) }}>Intervalo / almoço (opcional)</Text>
                <Row style={{ alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <Field label="De" value={h.break_start ?? ''} onChangeText={(v) => update(d, { break_start: v || null })} placeholder="12:00" maxLength={5} keyboardType="numbers-and-punctuation" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Field label="Até" value={h.break_end ?? ''} onChangeText={(v) => update(d, { break_end: v || null })} placeholder="13:00" maxLength={5} keyboardType="numbers-and-punctuation" />
                  </View>
                </Row>
              </>
            ) : null}
          </Card>
        );
      })}
      <ErrorText>{error}</ErrorText>
      {msg ? <Text style={{ color: colors.success, fontWeight: '600', marginBottom: space(3) }}>{msg}</Text> : null}
      <Button title="Salvar horários" onPress={save} loading={saving} />
    </Screen>
  );
}
