import { Platform, Share } from 'react-native';

/**
 * Copia o texto.
 * - Navegador: área de transferência (com alternativa para navegadores sem permissão).
 * - Celular (sem módulo de clipboard instalado): abre o menu de compartilhar, que tem "Copiar".
 * Retorna 'copied' quando copiou direto, 'shared' quando abriu o menu e 'failed' se não deu.
 */
export async function copyText(text: string): Promise<'copied' | 'shared' | 'failed'> {
  if (Platform.OS !== 'web') {
    await Share.share({ message: text });
    return 'shared';
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      await navigator.clipboard.writeText(text);
      return 'copied';
    }
  } catch {
    // sem permissão: tenta o jeito antigo
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok ? 'copied' : 'failed';
  } catch {
    return 'failed';
  }
}

/** Menu de compartilhar do sistema (no navegador, Web Share API; sem ela, copia). */
export async function shareText(text: string, url?: string): Promise<'shared' | 'copied' | 'failed'> {
  const full = url && !text.includes(url) ? `${text} ${url}` : text;
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: ShareData) => Promise<void> }) : null;
    if (nav?.share) {
      await nav.share({ text, url }).catch(() => {});
      return 'shared';
    }
    return copyText(full);
  }
  await Share.share({ message: full });
  return 'shared';
}
