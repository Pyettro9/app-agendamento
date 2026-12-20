import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { api } from '../../api';
import { categoryPath } from '../../components/BusinessResults';
import { MapView } from '../../components/map/MapView';
import { Avatar, Badge, Button, Card, Empty, Loading, Muted, Row, Screen, SectionTitle } from '../../components/ui';
import { useApp } from '../../context/AppContext';
import { WEEKDAYS } from '../../lib/availability';
import { formatDuration, formatPrice, whatsappLink } from '../../lib/format';
import { directionsUrl } from '../../lib/geo';
import type { Business, BusinessHours, Service } from '../../lib/types';
import { colors, space } from '../../theme';

export default function EmpresaScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { categories } = useApp();
  const [biz, setBiz] = useState<Business | null | undefined>(undefined);
  const [services, setServices] = useState<Service[]>([]);
  const [hours, setHours] = useState<BusinessHours[]>([]);

  useEffect(() => {
    if (!id) return;
    Promise.all([api.getBusiness(id), api.listServices(id), api.getHours(id)])
      .then(([b, s, h]) => {
        setBiz(b);
        setServices(s);
        setHours(h);
      })
      .catch(() => setBiz(null));
  }, [id]);

  if (biz === undefined) return <Loading />;
  if (!biz) return <Empty title="Empresa não encontrada" text="Ela pode ter saído do ar." />;

  const hasMap = biz.lat != null && biz.lng != null;
  const fullAddress = [biz.address, biz.city, biz.state].filter(Boolean).join(' — ');

  return (
    <Screen>
      <Stack.Screen options={{ title: biz.name }} />
      <Row style={{ gap: space(3), alignItems: 'flex-start' }}>
        <Avatar name={biz.name} size={64} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }}>{biz.name}</Text>
          <Text style={{ color: colors.primaryDark, fontWeight: '600', marginTop: 2 }}>{categoryPath(biz.category_id, categories)}</Text>
          <View style={{ marginTop: space(2) }}>
            <Badge
              label={biz.requires_confirmation ? 'A empresa confirma o agendamento' : 'Agendamento confirmado na hora'}
              tone={biz.requires_confirmation ? 'warning' : 'success'}
            />
          </View>
        </View>
      </Row>

      {biz.description ? <Text style={{ fontSize: 15, color: colors.text, lineHeight: 22, marginTop: space(4) }}>{biz.description}</Text> : null}

      <SectionTitle>Serviços</SectionTitle>
      {services.length === 0 ? (
        <Muted>Esta empresa ainda não cadastrou serviços.</Muted>
      ) : (
        services.map((s) => (
          <Card key={s.id}>
            <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View style={{ flex: 1, paddingRight: space(3) }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{s.name}</Text>
                {s.description ? <Muted>{s.description}</Muted> : null}
                <Muted style={{ marginTop: space(1) }}>
                  {formatDuration(s.duration_min)} · {formatPrice(s.price_cents)}
                </Muted>
              </View>
              <Button title="Agendar" small onPress={() => router.push({ pathname: '/agendar/[id]', params: { id: biz.id, service: s.id } })} />
            </Row>
          </Card>
        ))
      )}
      <Muted>O pagamento é feito diretamente no local.</Muted>

      <SectionTitle>Localização</SectionTitle>
      {hasMap ? <MapView markers={[{ id: biz.id, lat: biz.lat!, lng: biz.lng!, title: biz.name, subtitle: biz.address }]} height={240} /> : null}
      <Muted style={{ marginTop: space(2) }}>{fullAddress || 'Endereço não informado'}</Muted>
      {fullAddress ? (
        <Button title="Como chegar" variant="outline" style={{ marginTop: space(3) }} onPress={() => Linking.openURL(directionsUrl(biz.lat, biz.lng, fullAddress))} />
      ) : null}

      {biz.phone || biz.whatsapp ? (
        <>
          <SectionTitle>Contato</SectionTitle>
          <Row style={{ flexWrap: 'wrap' }}>
            {biz.whatsapp ? (
              <Button title="WhatsApp" variant="outline" small onPress={() => Linking.openURL(whatsappLink(biz.whatsapp!, `Olá! Vi a ${biz.name} no app.`))} />
            ) : null}
            {biz.phone ? <Button title={`Ligar ${biz.phone}`} variant="ghost" small onPress={() => Linking.openURL(`tel:${biz.phone}`)} /> : null}
          </Row>
        </>
      ) : null}

      <SectionTitle>Horário de funcionamento</SectionTitle>
      <Card>
        {[1, 2, 3, 4, 5, 6, 0].map((d) => {
          const h = hours.find((x) => x.weekday === d);
          const text =
            !h || h.closed || !h.opens
              ? 'Fechado'
              : `${h.opens} – ${h.closes}${h.break_start ? `  (intervalo ${h.break_start}–${h.break_end})` : ''}`;
          return (
            <Row key={d} style={{ justifyContent: 'space-between', paddingVertical: space(1.5) }}>
              <Text style={{ color: colors.text, fontWeight: '600' }}>{WEEKDAYS[d]}</Text>
              <Text style={{ color: text === 'Fechado' ? colors.muted : colors.text }}>{text}</Text>
            </Row>
          );
        })}
      </Card>
    </Screen>
  );
}
