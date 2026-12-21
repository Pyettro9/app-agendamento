// Plano Premium: ajudantes usados pelas telas (WhatsApp, link da página,
// marcação local de lembretes). Os cálculos puros ficam em reports.ts.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Linking, Platform } from 'react-native';
import type { Business } from './types';
import { whatsappLink } from './format';

/** Abre o WhatsApp com a mensagem pronta (wa.me). Nada é enviado sozinho. */
export function openWhatsApp(phone: string, text: string): Promise<void> {
  const url = whatsappLink(phone, text);
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener');
    return Promise.resolve();
  }
  return Linking.openURL(url);
}

// --- Link da página de agendamento -------------------------------------------

/** Mesmo endereço usado pela página pública do plano Essencial. */
const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL || 'https://agendacerta.app').replace(/\/$/, '');

function siteOrigin(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return SITE_URL;
}

/** /e/<slug> quando a empresa tem link próprio; senão a página /empresa/<id>. */
export function bookingPageUrl(business: Pick<Business, 'id'> & { slug?: string | null }): string {
  return business.slug ? `${siteOrigin()}/e/${business.slug}` : `${siteOrigin()}/empresa/${business.id}`;
}

// --- Suporte prioritário -----------------------------------------------------

/** Número do WhatsApp do suporte (EXPO_PUBLIC_SUPPORT_WHATSAPP no .env). */
export const SUPPORT_WHATSAPP = process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP?.trim() || '';

export function supportMessage(businessName: string, plan: string): string {
  return `[PRIORITÁRIO – Plano ${plan}] Olá! Sou da ${businessName} e preciso de ajuda com o Agenda Certa: `;
}

// --- Lembretes enviados (só neste aparelho) ----------------------------------

const REMINDERS_KEY = 'premium-reminders-v1';

/** id do agendamento -> data/hora (ISO) em que o lembrete foi aberto. */
export type SentReminders = Record<string, string>;

export async function loadSentReminders(): Promise<SentReminders> {
  try {
    const raw = await AsyncStorage.getItem(REMINDERS_KEY);
    const all = raw ? (JSON.parse(raw) as SentReminders) : {};
    // Esquece marcações com mais de 30 dias para não crescer para sempre.
    const limit = Date.now() - 30 * 86400000;
    return Object.fromEntries(Object.entries(all).filter(([, at]) => new Date(at).getTime() > limit));
  } catch {
    return {};
  }
}

export async function setReminderSent(id: string, sent: boolean): Promise<SentReminders> {
  const all = await loadSentReminders();
  if (sent) all[id] = new Date().toISOString();
  else delete all[id];
  await AsyncStorage.setItem(REMINDERS_KEY, JSON.stringify(all));
  return all;
}
