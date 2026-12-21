// Recebe as notificações em tempo real do Google Play (RTDN, via Google Pub/Sub push)
// sobre renovação, cancelamento, falha de pagamento, troca de plano etc., e atualiza
// status, plano e período da assinatura.
//
// Publique com --no-verify-jwt (o Google não envia token do Supabase) e proteja
// com UMA ou as DUAS opções abaixo (se configurar as duas, as duas são exigidas):
//
//  A) Recomendado — token assinado pelo Google (OIDC) na assinatura push do Pub/Sub:
//       supabase secrets set PUBSUB_SERVICE_ACCOUNT=<e-mail da conta de serviço do push>
//       supabase secrets set PUBSUB_AUDIENCE=https://<projeto>.supabase.co/functions/v1/play-notifications
//     e, no Pub/Sub, ative "Autenticação" na assinatura push com essa conta e esse público.
//  B) Senha na URL:
//       supabase secrets set PLAY_WEBHOOK_SECRET=<senha longa e aleatória>
//       URL de push: https://<projeto>.supabase.co/functions/v1/play-notifications?secret=<senha>
//
// Sem nenhuma das duas configurada a função recusa tudo.
//
// Mesmo que alguém forje uma notificação, o corpo NÃO é usado para mudar nada:
// a função só pega o purchaseToken e reconsulta o Google Play (fetchPlaySubscription);
// status, plano e validade vêm sempre do Google. E só atualiza assinaturas que já
// existem no banco (criadas pela verify-play-purchase de um usuário logado).
import { adminClient, fetchPlaySubscription, json, safeEqual, verifyGoogleIdToken } from '../_shared/play.ts';

async function isFromGoogle(req: Request): Promise<boolean> {
  const secret = Deno.env.get('PLAY_WEBHOOK_SECRET') ?? '';
  const serviceAccount = Deno.env.get('PUBSUB_SERVICE_ACCOUNT') ?? '';
  const audience = Deno.env.get('PUBSUB_AUDIENCE') ?? '';
  if (!secret && !serviceAccount) {
    console.error('play-notifications: configure PUBSUB_SERVICE_ACCOUNT ou PLAY_WEBHOOK_SECRET');
    return false;
  }
  if (secret && !safeEqual(new URL(req.url).searchParams.get('secret') ?? '', secret)) return false;
  if (serviceAccount) {
    const auth = req.headers.get('Authorization') ?? '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
    if (!token || !(await verifyGoogleIdToken(token, serviceAccount, audience || null))) return false;
  }
  return true;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method' }, 405);
  if (!(await isFromGoogle(req))) return json({ error: 'forbidden' }, 403);

  try {
    const body = await req.json();
    const raw = body?.message?.data;
    if (typeof raw !== 'string' || raw.length > 10_000) return json({ ok: true });
    const msg = JSON.parse(atob(raw));

    // Notificação de outro app: ignora.
    const pkg = Deno.env.get('PLAY_PACKAGE_NAME');
    if (pkg && msg?.packageName && msg.packageName !== pkg) return json({ ok: true });

    const token: unknown = msg?.subscriptionNotification?.purchaseToken;
    if (typeof token !== 'string' || !token || token.length > 4096) return json({ ok: true }); // teste ou outro tipo

    // A fonte da verdade é o Google, não o corpo da mensagem.
    const play = await fetchPlaySubscription(token);
    // Produto que não é nosso: ignora.
    if (!play.plan) return json({ ok: true });

    const admin = adminClient();
    const changes = {
      status: play.status,
      product_id: play.productId,
      plan: play.plan,
      billing_period: play.period,
      current_period_end: play.expiry,
      updated_at: new Date().toISOString(),
    };

    const { data: updated } = await admin.from('subscriptions').update(changes).eq('purchase_token', token).select('business_id');

    // Troca de plano feita no Play antes de o app avisar o servidor: o token é
    // novo, mas aponta para o antigo (informado pelo Google). Passa a assinatura
    // para o token novo.
    if (!updated?.length && play.linkedPurchaseToken) {
      await admin
        .from('subscriptions')
        .update({ ...changes, purchase_token: token })
        .eq('purchase_token', play.linkedPurchaseToken);
    }
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    // 200 evita reenvio infinito de mensagens malformadas; erros reais ficam no log.
    return json({ ok: false });
  }
});
