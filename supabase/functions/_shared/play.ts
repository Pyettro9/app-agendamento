// Utilitários para consultar o Google Play Developer API a partir das Edge Functions.
// Segredos necessários (supabase secrets set ...). NUNCA coloque estes valores no
// .env do app nem no GitHub: eles ficam só no Supabase.
//   GOOGLE_SERVICE_ACCOUNT_JSON  — JSON da conta de serviço com acesso ao Play Console
//   PLAY_PACKAGE_NAME            — ex.: com.agendacerta.app
// SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY o próprio Supabase
// fornece às funções; a service_role só existe aqui dentro do servidor.
import { createClient } from 'npm:@supabase/supabase-js@2';

const b64url = (data: ArrayBuffer | string) => {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data);
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

async function googleAccessToken(): Promise<string> {
  const sa = JSON.parse(Deno.env.get('GOOGLE_SERVICE_ACCOUNT_JSON') ?? '{}');
  if (!sa.client_email || !sa.private_key) throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON não configurado');
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/androidpublisher',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );
  const pem = sa.private_key.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claim}`));
  const jwt = `${header}.${claim}.${b64url(sig)}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: jwt }),
  });
  const json = await res.json();
  if (!json.access_token) throw new Error('Falha ao autenticar no Google');
  return json.access_token;
}

// ---------------------------------------------------------------------
// Planos: mesmos IDs de src/lib/plans.ts (PLAY_PRODUCT_IDS) e dos planos base
// de src/lib/billing.ts — mantenha iguais. Só estes produtos são aceitos.
// ---------------------------------------------------------------------
export type PlanId = 'essencial' | 'profissional' | 'premium';
export type BillingPeriod = 'monthly' | 'yearly';

export const PRODUCT_PLANS: Record<string, PlanId> = {
  plano_essencial: 'essencial',
  plano_profissional: 'profissional',
  plano_premium: 'premium',
  // Produto antigo único: quem já assinava continua no Profissional.
  assinatura_mensal: 'profissional',
};

export const BASE_PLAN_PERIODS: Record<string, BillingPeriod> = {
  mensal: 'monthly',
  anual: 'yearly',
};

export function isKnownProduct(productId: unknown): productId is string {
  return typeof productId === 'string' && Object.prototype.hasOwnProperty.call(PRODUCT_PLANS, productId);
}

export function planFromProductId(productId: string | null | undefined): PlanId | null {
  return productId && isKnownProduct(productId) ? PRODUCT_PLANS[productId] : null;
}

/** Plano base desconhecido (ex.: produto antigo sem "anual") conta como mensal. */
export function periodFromBasePlanId(basePlanId: string | null | undefined): BillingPeriod {
  return (basePlanId && BASE_PLAN_PERIODS[basePlanId]) || 'monthly';
}

export type PlayState = {
  status: 'active' | 'past_due' | 'canceled' | 'expired';
  productId: string | null;
  basePlanId: string | null;
  plan: PlanId | null;
  period: BillingPeriod;
  expiry: string | null;
  /** Token da assinatura substituída (troca de plano), se houver. */
  linkedPurchaseToken: string | null;
};

/** Consulta purchases.subscriptionsv2 e traduz para o status do nosso banco. */
export async function fetchPlaySubscription(purchaseToken: string): Promise<PlayState> {
  const pkg = Deno.env.get('PLAY_PACKAGE_NAME');
  if (!pkg) throw new Error('PLAY_PACKAGE_NAME não configurado');
  const token = await googleAccessToken();
  const res = await fetch(
    `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${pkg}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!res.ok) throw new Error(`Google Play respondeu ${res.status}`);
  const sub = await res.json();
  // Na troca de plano pode haver mais de um item; vale o que vence por último.
  const items: any[] = sub.lineItems ?? [];
  const line = items.reduce((a, b) => (String(b.expiryTime ?? '') > String(a.expiryTime ?? '') ? b : a), items[0] ?? {});
  const productId: string | null = line.productId ?? null;
  const basePlanId: string | null = line.offerDetails?.basePlanId ?? null;
  const map: Record<string, PlayState['status']> = {
    SUBSCRIPTION_STATE_ACTIVE: 'active',
    SUBSCRIPTION_STATE_IN_GRACE_PERIOD: 'past_due',
    SUBSCRIPTION_STATE_ON_HOLD: 'expired',
    SUBSCRIPTION_STATE_PAUSED: 'expired',
    SUBSCRIPTION_STATE_CANCELED: 'canceled', // continua valendo até expiryTime
    SUBSCRIPTION_STATE_EXPIRED: 'expired',
    SUBSCRIPTION_STATE_PENDING: 'expired',
  };
  return {
    status: map[sub.subscriptionState] ?? 'expired',
    productId,
    basePlanId,
    plan: planFromProductId(productId),
    period: periodFromBasePlanId(basePlanId),
    expiry: line.expiryTime ?? null,
    linkedPurchaseToken: sub.linkedPurchaseToken ?? null,
  };
}

export function adminClient() {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
}

/** Compara dois textos sem vazar, pelo tempo de resposta, quantos caracteres batem. */
export function safeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/**
 * Confere um token OIDC emitido pelo Google (ex.: o que o Pub/Sub envia no push
 * autenticado). O endpoint tokeninfo do Google valida assinatura e validade;
 * aqui conferimos emissor, conta de serviço e público.
 */
export async function verifyGoogleIdToken(idToken: string, expectedEmail: string, expectedAudience: string | null): Promise<boolean> {
  try {
    const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!res.ok) return false;
    const c = await res.json();
    const issOk = c.iss === 'https://accounts.google.com' || c.iss === 'accounts.google.com';
    const emailOk = c.email === expectedEmail && (c.email_verified === true || c.email_verified === 'true');
    const audOk = !expectedAudience || c.aud === expectedAudience;
    const notExpired = Number(c.exp) * 1000 > Date.now();
    return issOk && emailOk && audOk && notExpired;
  } catch {
    return false;
  }
}

// CORS aberto não é risco aqui: as funções exigem o token do usuário no
// cabeçalho Authorization (não usam cookies), então outro site não consegue
// agir em nome de ninguém.
export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}
