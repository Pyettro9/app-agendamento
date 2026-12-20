// Plano Essencial: link próprio da empresa, cor da marca e mensagem do WhatsApp.
import { Platform } from 'react-native';
import { colors } from '../theme';
import { normalize } from './format';

/** Endereço do site público. No navegador usa o próprio endereço aberto. */
export const PUBLIC_SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL || 'https://agendacerta.app').replace(/\/$/, '');

export function siteOrigin(): string {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return PUBLIC_SITE_URL;
}

/** Link da página de agendamento: https://agendacerta.app/e/barbearia-do-ze */
export function publicBookingUrl(slug: string): string {
  return `${siteOrigin()}/e/${slug}`;
}

/** "Barbearia do Zé" -> "barbearia-do-ze" (igual a public.slugify no banco). */
export function slugify(text: string): string {
  return normalize(text)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

/** 3 a 40 caracteres: letras minúsculas, números e hífen (sem hífen nas pontas). */
export function isValidSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/.test(slug);
}

export function isValidColor(c: string | null | undefined): c is string {
  return !!c && /^#[0-9A-Fa-f]{6}$/.test(c);
}

/** Cor da marca da empresa, ou a cor do app se não houver. */
export function brandColor(c: string | null | undefined): string {
  return isValidColor(c) ? c : colors.primary;
}

/** Texto branco ou escuro, o que tiver mais contraste com a cor de fundo. */
export function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.45 ? colors.text : '#FFFFFF';
}

/** Mistura a cor com branco (0 = cor pura, 1 = branco): fundo suave. */
export function softColor(hex: string, amount = 0.88): string {
  const n = parseInt(hex.slice(1), 16);
  const mix = (v: number) => Math.round(v + (255 - v) * amount);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(mix);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

/** Cores sugeridas no painel. */
export const BRAND_COLORS = ['#0E7C66', '#1F6FEB', '#6D28D9', '#DB2777', '#DC2626', '#EA580C', '#CA8A04', '#16202A'];

/** "sexta-feira, 25/12" */
export function formatDayForMessage(d: Date): string {
  return d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
}

/** Mensagem pronta para o WhatsApp da empresa. */
export function bookingWhatsappMessage(opts: { service: string; day: Date; time: string; name?: string }): string {
  const name = opts.name?.trim();
  return `Olá! Quero agendar ${opts.service} no dia ${formatDayForMessage(opts.day)} às ${opts.time}. Meu nome é ${name || '...'}`;
}
