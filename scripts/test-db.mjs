// Testes das regras do banco num Postgres embutido: npm run test:db
// Roda as migrações num Postgres embutido imitando o Supabase e testa as regras.
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { readFileSync } from 'node:fs';

const root = process.argv[2] ?? new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const db = new PGlite({ extensions: { btree_gist } });

// --- Imitação mínima do Supabase -------------------------------------------
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
`);

const run = (f) => db.exec(readFileSync(`${root}/supabase/migrations/${f}`, 'utf8'));
await run('0001_schema.sql');
await run('0002_categories.sql');
await db.exec(`
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public, auth to anon, authenticated, service_role;
grant all on storage.objects to authenticated;
`);
console.log('✓ migrações rodaram sem erro');

// --- Helpers ----------------------------------------------------------------
async function as(userId, fn) {
  const role = userId ? 'authenticated' : 'anon';
  await db.exec(`select set_config('request.jwt.claim.sub', '${userId ?? ''}', false); select set_config('request.jwt.claim.role', '${role}', false); set role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false);`);
  }
}
const q = async (sql, params) => (await db.query(sql, params)).rows;
let passed = 0;
function ok(cond, msg) {
  if (!cond) throw new Error('FALHOU: ' + msg);
  passed++;
  console.log('✓', msg);
}
async function fails(promise, re, msg) {
  try {
    await promise;
  } catch (e) {
    if (re && !re.test(e.message)) throw new Error(`FALHOU: ${msg} (erro inesperado: ${e.message})`);
    passed++;
    console.log('✓', msg, '→', e.message.split('\n')[0]);
    return;
  }
  throw new Error('FALHOU (deveria dar erro): ' + msg);
}

// --- Usuários ---------------------------------------------------------------
const [{ id: cli }] = await q(`insert into auth.users (email, raw_user_meta_data) values ('c@x.com', '{"full_name":"Carla","role":"client","phone":"119"}') returning id`);
const [{ id: cli2 }] = await q(`insert into auth.users (email, raw_user_meta_data) values ('d@x.com', '{"full_name":"Diego","role":"client"}') returning id`);
const [{ id: own }] = await q(`insert into auth.users (email, raw_user_meta_data) values ('e@x.com', '{"full_name":"Edu","role":"business"}') returning id`);
const [{ id: hacker }] = await q(`insert into auth.users (email, raw_user_meta_data) values ('h@x.com', '{"full_name":"H","role":"admin"}') returning id`);
ok((await q(`select role from profiles where id=$1`, [hacker]))[0].role === 'client', 'papel desconhecido no cadastro vira cliente');

// cliente não troca o próprio papel
await fails(as(cli, () => q(`update profiles set role='business' where id=$1`, [cli])), /tipo de conta/, 'cliente não vira empresa sozinho');

// cliente não cria empresa
await fails(as(cli, () => q(`insert into businesses (owner_id, name) values ($1, 'X')`, [cli])), /Apenas contas de empresa/, 'cliente não cria empresa');

// --- Empresa ----------------------------------------------------------------
const cat = (await q(`select id from categories where slug='barbearias'`))[0].id;
const [{ id: biz }] = await as(own, () =>
  q(`insert into businesses (owner_id, name, category_id, city, is_published, requires_confirmation, slot_interval_min) values ($1, 'Barbearia Teste', $2, 'São Paulo', true, false, 30) returning id`, [own, cat]),
);
const sub = (await q(`select status, current_period_end > now() + interval '29 days' as long from subscriptions where business_id=$1`, [biz]))[0];
ok(sub.status === 'trial' && sub.long, 'empresa nova ganha 30 dias de teste');

await fails(as(own, () => q(`insert into businesses (owner_id, name) values ($1, 'Segunda')`, [own])), /unique|duplicate/, 'uma empresa por conta');

// dono não consegue alterar a própria assinatura
const upd = await as(own, () => db.query(`update subscriptions set status='active', current_period_end=now()+interval '10 years' where business_id=$1`, [biz]));
ok(upd.affectedRows === 0, 'dono NÃO consegue se dar assinatura grátis');

// dono não consegue apagar a empresa (para recriar e ganhar outro teste)
const del = await as(own, () => db.query(`delete from businesses where id=$1`, [biz]));
ok(del.affectedRows === 0, 'empresa não pode ser apagada pelo app');

// horários e serviço
await as(own, () =>
  q(`insert into business_hours (business_id, weekday, closed, opens, closes, break_start, break_end)
     select $1, d, d = 0, case when d=0 then null else '09:00'::time end, case when d=0 then null else '18:00'::time end,
            case when d between 1 and 5 then '12:00'::time end, case when d between 1 and 5 then '13:00'::time end
     from generate_series(0,6) d`, [biz]),
);
const [{ id: svc }] = await as(own, () => q(`insert into services (business_id, name, duration_min, price_cents) values ($1, 'Corte', 30, 4500) returning id`, [biz]));

// outra conta não mexe nos serviços alheios
const hij = await as(cli, () => db.query(`update services set price_cents=1 where id=$1`, [svc]));
ok(hij.affectedRows === 0, 'cliente não altera serviço da empresa');

// --- Visitante anônimo ------------------------------------------------------
const pub = await as(null, () => q(`select name from businesses`));
ok(pub.length === 1, 'visitante anônimo vê empresa publicada');
ok((await as(null, () => q(`select * from services`))).length === 1, 'visitante vê serviços');

// --- Agendamentos -----------------------------------------------------------
// próxima segunda 10:00 em Brasília
const monday10 = (await q(`select ((date_trunc('week', now() at time zone 'America/Sao_Paulo') + interval '7 days 10 hours') at time zone 'America/Sao_Paulo') as t`))[0].t;
const at = (mins) => new Date(new Date(monday10).getTime() + mins * 60000).toISOString();
const book = (who, startIso, extra = '') =>
  as(who, () => q(`insert into appointments (business_id, service_id, client_id, starts_at, ends_at ${extra ? ', status' : ''}) values ($1,$2,$3,$4,$4::timestamptz + interval '1 minute' ${extra ? `, '${extra}'` : ''}) returning *`, [biz, svc, who, startIso]));

const [a1] = await book(cli, at(0), 'cancelled');
ok(a1.status === 'confirmed', 'sem confirmação manual → entra CONFIRMADO (mesmo tentando forçar outro status)');
ok(new Date(a1.ends_at) - new Date(a1.starts_at) === 30 * 60000, 'fim calculado pela duração do serviço');
ok(a1.client_name === 'Carla' && a1.service_name === 'Corte', 'nome do cliente e do serviço gravados');

await fails(book(cli2, at(0)), /appointments_no_overlap/, 'não deixa dois clientes no mesmo horário');
await fails(book(cli2, at(15)), /appointments_no_overlap|Horário inválido/, 'não deixa horário sobreposto');
await fails(book(cli2, at(7)), /Horário inválido/, 'não deixa horário fora da grade (10:07)');
await fails(book(cli2, at(120)), /expediente/, 'não deixa agendar no almoço (12:00)');
await fails(book(cli2, at(-120)), /expediente/, 'não deixa agendar antes de abrir (08:00)');
await fails(book(cli2, at(-7 * 24 * 60 - 60 * 24 * 7)), /passado|expediente/, 'não deixa agendar no passado');
await fails(book(own, at(60)), /row-level security/, 'conta de empresa não agenda como cliente');
await fails(as(cli2, () => q(`insert into appointments (business_id, service_id, client_id, starts_at, ends_at) values ($1,$2,$3,$4,$4)`, [biz, svc, cli, at(60)])), /row-level security/, 'cliente não agenda em nome de outro');

// confirmação manual
await as(own, () => q(`update businesses set requires_confirmation=true where id=$1`, [biz]));
const [a2] = await book(cli2, at(60));
ok(a2.status === 'pending', 'com confirmação manual → entra AGUARDANDO');

// privacidade
ok((await as(cli2, () => q(`select id from appointments`))).length === 1, 'cliente só vê os próprios agendamentos');
ok((await as(own, () => q(`select id from appointments`))).length === 2, 'empresa vê todos os seus agendamentos');
ok((await as(cli2, () => q(`select id from profiles`))).length === 1, 'cliente não lê perfil de outros');
const busy = await as(null, () => q(`select * from get_busy_slots($1, $2, $3)`, [biz, at(-600), at(600)]));
ok(busy.length === 2 && !('client_id' in busy[0]), 'horários ocupados públicos sem dados do cliente');

// status
await fails(as(cli2, () => q(`update appointments set status='confirmed' where id=$1`, [a2.id])), /só pode cancelar/, 'cliente não confirma o próprio agendamento');
await fails(as(cli2, () => q(`update appointments set starts_at=starts_at + interval '1 hour' where id=$1`, [a2.id])), /status/, 'cliente não muda o horário');
await as(own, () => q(`update appointments set status='confirmed' where id=$1`, [a2.id]));
ok((await q(`select status from appointments where id=$1`, [a2.id]))[0].status === 'confirmed', 'empresa confirma');
await as(cli2, () => q(`update appointments set status='cancelled' where id=$1`, [a2.id]));
ok((await q(`select status from appointments where id=$1`, [a2.id]))[0].status === 'cancelled', 'cliente cancela');
await fails(as(own, () => q(`update appointments set status='confirmed' where id=$1`, [a2.id])), /finalizado/, 'cancelado não volta a confirmado');
const [a3] = await book(cli2, at(60));
ok(a3.status === 'pending', 'horário cancelado fica livre de novo');

// cliente continua vendo a empresa no histórico se ela sair do ar
await as(own, () => q(`update businesses set is_published=false where id=$1`, [biz]));
ok((await as(null, () => q(`select id from businesses`))).length === 0, 'empresa despublicada some para visitantes');
ok((await as(cli, () => q(`select id from businesses`))).length === 1, 'cliente com agendamento ainda vê o nome da empresa');
ok((await as(null, () => q(`select id from services`))).length === 0, 'serviços de empresa fora do ar ficam ocultos');
await fails(book(cli, at(90)), /não está aceitando/, 'empresa fora do ar não recebe agendamento');

// assinatura vencida
await as(own, () => q(`update businesses set is_published=true where id=$1`, [biz]));
await q(`update subscriptions set current_period_end = now() - interval '1 day' where business_id=$1`, [biz]);
ok((await as(null, () => q(`select id from businesses`))).length === 0, 'assinatura vencida → some das buscas');
await q(`update subscriptions set status='canceled', current_period_end = now() + interval '5 days' where business_id=$1`, [biz]);
ok((await as(null, () => q(`select id from businesses`))).length === 1, 'cancelada no Google Play mas dentro do período pago → continua no ar');

// servidor (service_role) pode mudar status
await q(`update appointments set status='no_show' where id=$1`, [a3.id]);
ok((await q(`select status from appointments where id=$1`, [a3.id]))[0].status === 'no_show', 'servidor/admin altera status');

console.log(`\nTODOS OS ${passed} TESTES DO BANCO PASSARAM`);
