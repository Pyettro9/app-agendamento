// Botão "Lembrar pelo WhatsApp": abre o wa.me com o texto pronto
// (hoje/amanhã/dia X). Não usa a API paga do WhatsApp — a empresa só toca em enviar.
import { useMyBusiness } from '../../context/BusinessContext';
import { openWhatsApp } from '../../lib/premium';
import { reminderMessage } from '../../lib/reports';
import type { Appointment } from '../../lib/types';
import { Button } from '../ui';

export function canRemind(a: Appointment): boolean {
  return !!a.client_phone && (a.status === 'pending' || a.status === 'confirmed') && new Date(a.starts_at).getTime() > Date.now();
}

export function ReminderButton({ a, sent, onSent }: { a: Appointment; sent?: boolean; onSent?: (a: Appointment) => void }) {
  const { business, can } = useMyBusiness();
  if (!business || !can('lembrete_whatsapp') || !canRemind(a)) return null;
  return (
    <Button
      title={sent ? '✓ Lembrete enviado' : 'Lembrar pelo WhatsApp'}
      small
      variant={sent ? 'ghost' : 'outline'}
      onPress={async () => {
        await openWhatsApp(a.client_phone!, reminderMessage(a, business.name));
        onSent?.(a);
      }}
    />
  );
}
