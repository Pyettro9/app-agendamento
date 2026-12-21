// Plano Essencial: página pública de agendamento da empresa (agendacerta.app/e/<slug>).
// Funciona sem login: o cliente escolhe serviço, dia e horário e cai no WhatsApp
// da empresa com a mensagem pronta. Logado como cliente, também confirma pelo app.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { api } from '../../api';
import { Empty, ErrorText, Field, Loading, Muted } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { computeSlots, isDayBlocked, WEEKDAYS_SHORT, type Slot } from '../../lib/availability';
import { addDays, formatDate, formatDuration, formatPrice, sameDay, startOfDay, whatsappLink } from '../../lib/format';
import { bookingWhatsappMessage, brandColor, softColor, textOn } from '../../lib/publicPage';
import type { Business, BusinessHours, BusySlot, Service } from '../../lib/types';
import { APP_NAME, colors, MAX_WIDTH, radius, space } from '../../theme';

const DAYS_AHEAD = 30;
const WHATSAPP_GREEN = '#25D366';

export default function PaginaPublica() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const { profile } = useApp();

  const [biz, setBiz] = useState<Business | null>(null);
  const [services, setServices] = useState<Service[]>([]);
  const [hours, setHours] = useState<BusinessHours[]>([]);
  const [blocks, setBlocks] = useState<BusySlot[]>([]);
  const [serviceId, setServiceId] = useState<string>();
  const [day, setDay] = useState<Date>(startOfDay(new Date()));
  const [busy, setBusy] = useState<BusySlot[]>([]);
  const [slot, setSlot] = useState<Slot | null>(null);
  const [name, setName] = useState(profile?.role === 'client' ? profile.full_name : '');
  const [loading, setLoading] = useState(true);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<null | { pending: boolean; when: string }>(null);

  const days = useMemo(() => Array.from({ length: DAYS_AHEAD }, (_, i) => addDays(startOfDay(new Date()), i)), []);

  useEffect(() => {
    if (!slug) return;
    let alive = true;
    (async () => {
      try {
        const b = await api.getBusinessBySlug(String(slug));
        if (!alive) return;
        setBiz(b);
        if (!b) return;
        const today = startOfDay(new Date());
        const [s, h, bl] = await Promise.all([
          api.listServices(b.id),
          api.getHours(b.id),
          api.getBlockedSlots(b.id, today, addDays(today, DAYS_AHEAD + 1)).catch(() => [] as BusySlot[]),
        ]);
        if (!alive) return;
        setServices(s);
        setHours(h);
        setBlocks(bl);
        if (s.length === 1) setServiceId(s[0].id);
        // Começa no primeiro dia aberto e sem bloqueio.
        const first = days.find((d) => {
          const wh = h.find((x) => x.weekday === d.getDay());
          return wh && !wh.closed && !isDayBlocked(d, bl);
        });
        if (first) setDay(first);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [slug, days]);

  useEffect(() => {
    if (profile?.role === 'client' && profile.full_name) setName((n) => n || profile.full_name);
  }, [profile]);

  const loadBusy = (d: Date) => {
    if (!biz) return;
    setLoadingSlots(true);
    api
      .getBusySlots(biz.id, d, addDays(d, 1))
      .then(setBusy)
      .catch(() => setBusy([]))
      .finally(() => setLoadingSlots(false));
  };

  useEffect(() => {
    setSlot(null);
    loadBusy(day);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [biz, day]);

  const svc = services.find((s) => s.id === serviceId);
  const slots = useMemo(
    () =>
      svc && biz
        ? computeSlots({
            day,
            hours: hours.find((h) => h.weekday === day.getDay()),
            durationMin: svc.duration_min,
            stepMin: biz.slot_interval_min,
            busy,
            blocks,
          })
        : [],
    [svc, biz, day, hours, busy, blocks],
  );

  if (loading) return <Loading />;
  if (!biz) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
        <Stack.Screen options={{ title: 'Página não encontrada' }} />
        <Empty
          title="Página não encontrada"
          text="Confira o link com a empresa. Ela pode ter mudado o endereço ou estar fora do ar."
        />
      </SafeAreaView>
    );
  }

  const brand = brandColor(biz.brand_color);
  const onBrand = textOn(brand);
  const soft = softColor(brand);
  const phone = biz.whatsapp || biz.phone;
  const isClient = profile?.role === 'client';

  const message = svc && slot ? bookingWhatsappMessage({ service: svc.name, day: slot.start, time: slot.label, name }) : '';
  const waUrl = phone && message ? whatsappLink(phone, message) : '';

  const openWhatsapp = () => {
    if (waUrl) Linking.openURL(waUrl).catch(() => setError('Não foi possível abrir o WhatsApp.'));
  };

  const confirmInApp = async () => {
    if (!svc || !slot) return;
    if (!profile) {
      router.push({ pathname: '/entrar', params: { next: `/e/${biz.slug}` } });
      return;
    }
    setSaving(true);
    setError('');
    try {
      const a = await api.createAppointment({ businessId: biz.id, serviceId: svc.id, startsAt: slot.start });
      setDone({ pending: a.status === 'pending', when: `${formatDate(slot.start)} às ${slot.label} — ${svc.name}` });
    } catch (e: any) {
      setError(e.message ?? 'Não foi possível agendar.');
      loadBusy(day);
    } finally {
      setSaving(false);
    }
  };

  const header = (
    <View style={[styles.hero, { backgroundColor: brand }]}>
      <View style={styles.inner}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(3) }}>
          {biz.logo_url ? (
            <Image source={{ uri: biz.logo_url }} style={styles.logo} accessibilityLabel={`Logo de ${biz.name}`} />
          ) : (
            <View style={[styles.logo, { backgroundColor: soft, alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={{ color: brand, fontSize: 26, fontWeight: '800' }}>{initials(biz.name)}</Text>
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={[styles.bizName, { color: onBrand }]}>{biz.name}</Text>
            {biz.city ? (
              <Text style={{ color: onBrand, opacity: 0.85, marginTop: 2 }}>
                {[biz.address, biz.city].filter(Boolean).join(' · ')}
              </Text>
            ) : null}
          </View>
        </View>
        {biz.description ? <Text style={{ color: onBrand, opacity: 0.9, marginTop: space(3), lineHeight: 20 }}>{biz.description}</Text> : null}
      </View>
    </View>
  );

  if (done) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['left', 'right', 'bottom']}>
        <Stack.Screen options={{ headerShown: false, title: biz.name }} />
        <ScrollView>
          {header}
          <View style={[styles.inner, { padding: space(4), alignItems: 'center' }]}>
            <Text style={{ fontSize: 56, marginTop: space(4) }}>{done.pending ? '⏳' : '✅'}</Text>
            <Text style={styles.doneTitle}>{done.pending ? 'Pedido enviado!' : 'Horário agendado!'}</Text>
            <Muted style={{ textAlign: 'center', marginTop: space(2) }}>{done.when}</Muted>
            <Muted style={{ textAlign: 'center', marginTop: space(3) }}>
              {done.pending ? 'A empresa vai confirmar seu horário. Acompanhe em "Meus horários".' : 'Pagamento no local. Até lá!'}
            </Muted>
            <BrandButton title="Ver meus horários" color={brand} textColor={onBrand} onPress={() => router.replace('/agendamentos')} />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['left', 'right', 'bottom']}>
      <Stack.Screen options={{ headerShown: false, title: biz.name }} />
      <ScrollView keyboardShouldPersistTaps="handled">
        {header}
        <View style={[styles.inner, { padding: space(4) }]}>
          <Text style={styles.section}>1. Escolha o serviço</Text>
          {services.length === 0 ? <Muted>Esta empresa ainda não cadastrou serviços.</Muted> : null}
          {services.map((s) => {
            const active = s.id === serviceId;
            return (
              <Pressable
                key={s.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setServiceId(s.id)}
                style={[styles.card, active && { borderColor: brand, borderWidth: 2, backgroundColor: soft }]}
              >
                <Text style={{ fontWeight: '700', fontSize: 16, color: colors.text }}>{s.name}</Text>
                <Muted>
                  {formatDuration(s.duration_min)} · {formatPrice(s.price_cents)}
                </Muted>
                {s.description ? <Muted style={{ marginTop: 2 }}>{s.description}</Muted> : null}
              </Pressable>
            );
          })}

          {svc ? (
            <>
              <Text style={styles.section}>2. Escolha o dia</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ flexGrow: 0 }}
                contentContainerStyle={{ gap: space(2), paddingBottom: space(1), alignItems: 'flex-start' }}
              >
                {days.map((d) => {
                  const h = hours.find((x) => x.weekday === d.getDay());
                  const closed = !h || h.closed || isDayBlocked(d, blocks);
                  const active = sameDay(d, day);
                  return (
                    <Pressable
                      key={d.toISOString()}
                      accessibilityRole="button"
                      accessibilityLabel={`${d.toLocaleDateString('pt-BR')}${closed ? ' (fechado)' : ''}`}
                      disabled={closed}
                      onPress={() => setDay(d)}
                      style={[styles.day, active && { backgroundColor: brand, borderColor: brand }, closed && { opacity: 0.35 }]}
                    >
                      <Text style={[styles.dayWeek, active && { color: onBrand }]}>{WEEKDAYS_SHORT[d.getDay()]}</Text>
                      <Text style={[styles.dayNum, active && { color: onBrand }]}>{d.getDate()}</Text>
                      <Text style={[styles.dayWeek, active && { color: onBrand }]}>
                        {d.toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '')}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <Text style={styles.section}>3. Escolha o horário</Text>
              {loadingSlots ? (
                <Loading />
              ) : slots.length === 0 ? (
                <Muted>Sem horários livres neste dia. Escolha outro dia.</Muted>
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                  {slots.map((s) => {
                    const active = slot?.label === s.label;
                    return (
                      <Pressable
                        key={s.label}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          setSlot(s);
                          setError('');
                        }}
                        style={[styles.chip, active && { backgroundColor: brand, borderColor: brand }]}
                      >
                        <Text style={[styles.chipText, active && { color: onBrand }]}>{s.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {slot ? (
                <>
                  <Text style={styles.section}>4. Confirme</Text>
                  <View style={styles.card}>
                    <Text style={{ fontWeight: '700', color: colors.text, fontSize: 16 }}>{svc.name}</Text>
                    <Muted>
                      {formatDate(slot.start)} às {slot.label} · {formatDuration(svc.duration_min)}
                    </Muted>
                    <Muted>{formatPrice(svc.price_cents)} — pagamento no local</Muted>
                  </View>

                  {phone ? (
                    <>
                      <Field label="Seu nome" value={name} onChangeText={setName} placeholder="Como a empresa deve te chamar" maxLength={80} />
                      <BrandButton
                        title="Agendar pelo WhatsApp"
                        color={WHATSAPP_GREEN}
                        textColor="#fff"
                        onPress={openWhatsapp}
                        testID="botao-whatsapp"
                      />
                      <Muted style={{ textAlign: 'center', marginTop: space(2) }}>
                        Abre o WhatsApp da empresa com a mensagem pronta. É só enviar.
                      </Muted>
                    </>
                  ) : null}

                  <ErrorText>{error}</ErrorText>
                  {profile && !isClient ? null : (
                    <BrandButton
                      title={isClient ? 'Confirmar pelo app' : 'Tenho conta: entrar e confirmar pelo app'}
                      color="#fff"
                      textColor={brand}
                      border={brand}
                      loading={saving}
                      onPress={confirmInApp}
                    />
                  )}
                  {biz.requires_confirmation ? (
                    <Muted style={{ marginTop: space(2), textAlign: 'center' }}>Esta empresa confirma os agendamentos manualmente.</Muted>
                  ) : null}
                </>
              ) : null}
            </>
          ) : null}

          <Pressable accessibilityRole="link" onPress={() => router.replace('/')} style={{ marginTop: space(8), alignItems: 'center' }}>
            <Text style={{ color: colors.muted, fontSize: 13 }}>
              Agendamento online por <Text style={{ fontWeight: '700', color: colors.primary }}>{APP_NAME}</Text>
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter((w) => w.length > 2)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join('') || name.slice(0, 1).toUpperCase()
  );
}

function BrandButton(props: {
  title: string;
  color: string;
  textColor: string;
  border?: string;
  loading?: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      testID={props.testID}
      disabled={props.loading}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: props.color, marginTop: space(3) },
        props.border ? { borderWidth: 1, borderColor: props.border } : null,
        (pressed || props.loading) && { opacity: 0.8 },
      ]}
    >
      <Text style={{ color: props.textColor, fontSize: 16, fontWeight: '700' }}>{props.loading ? 'Aguarde...' : props.title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  inner: { width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  hero: { paddingHorizontal: space(4), paddingTop: space(10), paddingBottom: space(6) },
  logo: { width: 64, height: 64, borderRadius: 32, backgroundColor: '#fff' },
  bizName: { fontSize: 22, fontWeight: '800' },
  section: { fontSize: 18, fontWeight: '700', color: colors.text, marginTop: space(5), marginBottom: space(3) },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: space(4), borderWidth: 1, borderColor: colors.border, marginBottom: space(3) },
  day: { width: 64, paddingVertical: space(2.5), borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', alignItems: 'center' },
  dayWeek: { fontSize: 12, color: colors.muted, fontWeight: '600', textTransform: 'capitalize' },
  dayNum: { fontSize: 20, fontWeight: '800', color: colors.text, marginVertical: 2 },
  chip: { paddingHorizontal: space(3.5), paddingVertical: space(2), borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: '#fff', marginRight: space(2), marginBottom: space(2) },
  chipText: { color: colors.text, fontSize: 14, fontWeight: '600' },
  button: { minHeight: 50, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space(5) },
  doneTitle: { fontSize: 22, fontWeight: '800', color: colors.text, marginTop: space(3), textAlign: 'center' },
});
