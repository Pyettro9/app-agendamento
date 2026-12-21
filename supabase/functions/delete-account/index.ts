// Exclui a conta do usuário logado (exigência do Google Play).
// Apaga o usuário do Auth; perfil, empresa, serviços e agendamentos saem em cascata.
// O registro de "teste grátis já usado" (trial_claims) é mantido de propósito.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { adminClient, cors, json } from '../_shared/play.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return json({ error: 'method' }, 405);

  // Só apaga a conta dona do token enviado; o id nunca vem do corpo do pedido.
  const auth = req.headers.get('Authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return json({ error: 'Não autenticado' }, 401);
  const userClient = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false },
  });
  const { data } = await userClient.auth.getUser();
  if (!data.user) return json({ error: 'Não autenticado' }, 401);

  const { error } = await adminClient().auth.admin.deleteUser(data.user.id);
  if (error) {
    console.error(error);
    return json({ error: 'Não foi possível excluir a conta' }, 500);
  }
  return json({ ok: true });
});
