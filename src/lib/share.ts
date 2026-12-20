import { Platform, Share } from 'react-native';

/**
 * Copia o texto. No navegador usa a área de transferência; no celular (sem
 * módulo de clipboard instalado) abre o menu de compartilhar, que tem "Copiar".
 * Retorna true quando copiou direto.
 */
export async function copyText(text: string): Promise<boolean> {
  if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // sem permissão: cai no compartilhar
    }
  }
  await shareText(text);
  return false;
}

/** Menu de compartilhar do sistema (no navegador, Web Share API quando existe). */
export async function shareText(text: string, url?: string): Promise<void> {
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: ShareData) => Promise<void> }) : null;
    if (nav?.share) {
      await nav.share({ text, url }).catch(() => {});
      return;
    }
    if (nav?.clipboard) await nav.clipboard.writeText(url ? `${text} ${url}` : text).catch(() => {});
    return;
  }
  await Share.share({ message: url && !text.includes(url) ? `${text} ${url}` : text });
}
