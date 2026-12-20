// Utilitários para consultar o Google Play Developer API a partir das Edge Functions.
// Segredos necessários (supabase secrets set ...):
//   GOOGLE_SERVICE_ACCOUNT_JSON  — JSON da conta de serviço com acesso ao Play Console
//   PLAY_PACKAGE_NAME            — ex.: com.agendacerta.app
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

export type PlayState = {
  status: 'active' | 'past_due' | 'canceled' | 'expired';
  productId: string | null;
  expiry: string | null;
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
  const line = (sub.lineItems ?? [])[0] ?? {};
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
    productId: line.productId ?? null,
    expiry: line.expiryTime ?? null,
  };
}

export function adminClient() {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
}

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}
