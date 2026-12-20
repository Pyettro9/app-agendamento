import { Text, View } from 'react-native';
import { formatDate, formatTime, STATUS_LABEL } from '../lib/format';
import type { Appointment } from '../lib/types';
import { colors, space } from '../theme';
import { Badge, Card, Muted, Row } from './ui';

export function statusTone(s: Appointment['status']) {
  if (s === 'confirmed' || s === 'completed') return 'success' as const;
  if (s === 'pending') return 'warning' as const;
  if (s === 'cancelled' || s === 'no_show') return 'danger' as const;
  return 'neutral' as const;
}

export function AppointmentCard({ a, title, children }: { a: Appointment; title: string; children?: React.ReactNode }) {
  return (
    <Card>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1, paddingRight: space(2) }}>
          <Text style={{ fontSize: 13, color: colors.muted, fontWeight: '600' }}>
            {formatDate(a.starts_at)} · {formatTime(a.starts_at)}–{formatTime(a.ends_at)}
          </Text>
          <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text, marginTop: 2 }}>{title}</Text>
          <Muted>{a.service_name}</Muted>
          {a.notes ? <Muted style={{ fontStyle: 'italic', marginTop: space(1) }}>“{a.notes}”</Muted> : null}
        </View>
        <Badge label={STATUS_LABEL[a.status]} tone={statusTone(a.status)} />
      </Row>
      {children ? <Row style={{ marginTop: space(3), flexWrap: 'wrap' }}>{children}</Row> : null}
    </Card>
  );
}
