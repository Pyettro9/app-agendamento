// Chamada pelo app depois que a empresa paga (ou troca de plano) no Google Play.
// Valida o token no Google e grava status, plano e período da empresa do usuário logado.
// Só aceita os produtos conhecidos (plano_essencial, plano_profissional, plano_premium
// e o antigo assinatura_mensal) — veja PRODUCT_PLANS em ../_shared/play.ts.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { adminClient, cors, fetchPlaySubscription, isKnownProduct, json } from '../_shared/play.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  try {
    // Quem está chamando? getUser() confere o token no Supabase Auth; a empresa
    // é buscada pelo dono (owner_id = usuário logado), nunca por um id vindo do app.
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) return json({ error: 'Não autenticado' }, 401);
    const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: authHeader } },
      auth: { persistSession: false },
    });
    const { data: userData } = await userClient.auth.getUser();
    const user = userData.user;
    if (!user) return json({ error: 'Não autenticado' }, 401);

    // O plano e a validade NUNCA vêm do app: só o token, que é conferido no Google.
    const { productId, purchaseToken } = await req.json();
    if (typeof purchaseToken !== 'string' || !purchaseToken || purchaseToken.length > 4096 || !isKnownProduct(productId)) {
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
    if (!play.productId || play.productId !== productId || !play.plan) return json({ error: 'Produto não confere' }, 400);
    if (play.status === 'expired') return json({ error: 'Assinatura não está ativa no Google Play' }, 402);

    // Troca de plano: o token novo aponta para o antigo (linkedPurchaseToken).
    // Se o antigo pertence a outra empresa, não deixamos "herdar" a assinatura.
    if (play.linkedPurchaseToken) {
      const { data: linked } = await admin
        .from('subscriptions')
        .select('business_id')
        .eq('purchase_token', play.linkedPurchaseToken)
        .neq('business_id', biz.id)
        .maybeSingle();
      if (linked) return json({ error: 'Esta compra pertence a outra empresa' }, 409);
    }

    const { data, error } = await admin
      .from('subscriptions')
      .upsert(
        {
          business_id: biz.id,
          status: play.status,
          provider: 'google_play',
          product_id: play.productId,
          plan: play.plan,
          billing_period: play.period,
          purchase_token: purchaseToken,
          current_period_end: play.expiry,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'business_id' },
      )
      .select('business_id, status, provider, product_id, plan, billing_period, current_period_end')
      .single();
    if (error) throw error;
    return json(data);
  } catch (e) {
    console.error(e);
    return json({ error: 'Falha ao validar a assinatura' }, 500);
  }
});
