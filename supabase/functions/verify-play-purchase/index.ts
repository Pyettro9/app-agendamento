// Chamada pelo app depois que a empresa paga no Google Play.
// Valida o token no Google e ativa a assinatura da empresa do usuário logado.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { adminClient, cors, fetchPlaySubscription, json } from '../_shared/play.ts';

const ALLOWED_PRODUCTS = (Deno.env.get('PLAY_SUBSCRIPTION_IDS') ?? 'assinatura_mensal').split(',').map((s) => s.trim());

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  try {
    // Quem está chamando?
    const authHeader = req.headers.get('Authorization') ?? '';
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
    const { data: userData } = await userClient.auth.getUser();
    const user = userData.user;
    if (!user) return json({ error: 'Não autenticado' }, 401);

    const { productId, purchaseToken } = await req.json();
    if (typeof purchaseToken !== 'string' || !purchaseToken || !ALLOWED_PRODUCTS.includes(productId)) {
      return json({ error: 'Dados inválidos' }, 400);
    }

    const admin = adminClient();
    const { data: biz } = await admin.from('businesses').select('id').eq('owner_id', user.id).maybeSingle();
    if (!biz) return json({ error: 'Cadastre a empresa antes de assinar' }, 400);

    // O mesmo pagamento não pode ativar duas empresas.
    const { data: other } = await admin
      .from('subscriptions')
      .select('business_id')
      .eq('purchase_token', purchaseToken)
      .neq('business_id', biz.id)
      .maybeSingle();
    if (other) return json({ error: 'Esta compra já está vinculada a outra empresa' }, 409);

    const play = await fetchPlaySubscription(purchaseToken);
    if (play.productId && play.productId !== productId) return json({ error: 'Produto não confere' }, 400);
    if (play.status === 'expired') return json({ error: 'Assinatura não está ativa no Google Play' }, 402);

    const { data, error } = await admin
      .from('subscriptions')
      .upsert(
        {
          business_id: biz.id,
          status: play.status,
          provider: 'google_play',
          product_id: productId,
          purchase_token: purchaseToken,
          current_period_end: play.expiry,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'business_id' },
      )
      .select('business_id, status, provider, product_id, current_period_end')
      .single();
    if (error) throw error;
    return json(data);
  } catch (e) {
    console.error(e);
    return json({ error: 'Falha ao validar a assinatura' }, 500);
  }
});
