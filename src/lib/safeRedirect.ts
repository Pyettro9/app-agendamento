/**
 * Endereço de volta depois do login (?next=...). Só aceita caminhos do próprio
 * app ("/e/barbearia"), nunca outro site ("https://golpe.com" ou "//golpe.com"),
 * para o link de login não servir de isca de phishing.
 */
export function safeNext(next: string | string[] | null | undefined): string | null {
  const v = Array.isArray(next) ? next[0] : next;
  if (!v || typeof v !== 'string') return null;
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\') || /[\u0000-\u001f]/.test(v)) return null;
  return v;
}
