// Recebe as notificações em tempo real do Google Play (RTDN, via Google Pub/Sub push)
// sobre renovação, cancelamento, falha de pagamento etc., e atualiza a assinatura.
// Configure a URL de push como:
//   https://<projeto>.supabase.co/functions/v1/play-notifications?secret=<PLAY_WEBHOOK_SECRET>
// e publique esta função com --no-verify-jwt (o Google não envia token do Supabase).
import { adminClient, fetchPlaySubscription, json } from '../_shared/play.ts';

Deno.serve(async (req) => {
  const secret = Deno.env.get('PLAY_WEBHOOK_SECRET');
  if (!secret || new URL(req.url).searchParams.get('secret') !== secret) return json({ error: 'forbidden' }, 403);

  try {
    const body = await req.json();
    const raw = body?.message?.data;
    if (!raw) return json({ ok: true });
    const msg = JSON.parse(atob(raw));
    const token: string | undefined = msg?.subscriptionNotification?.purchaseToken;
    if (!token) return json({ ok: true }); // teste ou outro tipo de notificação

    const play = await fetchPlaySubscription(token);
    const admin = adminClient();
    await admin
      .from('subscriptions')
      .update({ status: play.status, current_period_end: play.expiry, updated_at: new Date().toISOString() })
      .eq('purchase_token', token);
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    // 200 evita reenvio infinito de mensagens malformadas; erros reais ficam no log.
    return json({ ok: false });
  }
});
