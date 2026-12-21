// Testes de segurança (0008_seguranca.sql): node scripts/test-db-seguranca.mjs
// Roda 0001–0008 num Postgres embutido imitando o Supabase e confere que:
//  * um usuário não lê nem altera dados de outro;
//  * o visitante sem login (anon) não tira dados das tabelas nem das funções;
//  * ninguém muda o próprio plano/assinatura, vira empresa ou troca o dono.
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { readFileSync } from 'node:fs';

const root = process.argv[2] ?? new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const db = new PGlite({ extensions: { btree_gist } });

// --- Imitação mínima do Supabase -------------------------------------------
await db.exec(`
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key default gen_random_uuid(), email text, raw_user_meta_data jsonb default '{}'::jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon') $$;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
grant usage on schema auth, storage to anon, authenticated, service_role;
grant execute on all functions in schema auth to anon, authenticated, service_role;
grant all on storage.objects to authenticated;
`);

// O Supabase dá a anon/authenticated acesso a toda tabela e função nova
// (default privileges). Imitamos isso depois de cada migração até a 0007.
const supabaseDefaults = () => db.exec(`
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;
`);
const run = (f) => db.exec(readFileSync(`${root}/supabase/migrations/${f}`, 'utf8'));
for (const f of ['0001_schema.sql', '0002_categories.sql', '0003_plans.sql', '0005_essencial.sql', '0006_profissional.sql', '0007_premium.sql']) {
  await run(f);
  await supabaseDefaults();
}
await run('0008_seguranca.sql');
console.log('✓ migrações 0001–0008 rodaram sem erro');
await run('0008_seguranca.sql');
console.log('✓ 0008 pode rodar de novo (idempotente)');

// --- Helpers ----------------------------------------------------------------
async function as(userId, fn) {
  const role = userId ? 'authenticated' : 'anon';
  await db.exec(`select set_config('request.jwt.claim.sub', '${userId ?? ''}', false); select set_config('request.jwt.claim.role', '${role}', false); set role ${role};`);
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false); select set_config('request.jwt.claim.role', '', false);`);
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
/** Passa se a consulta der "sem permissão" ou não devolver nenhuma linha. */
async function nothing(promise, msg) {
  try {
    const rows = await promise;
    ok(rows.length === 0, msg + ` (0 linhas)`);
  } catch (e) {
    if (!/permission denied|Sem permissão|row-level security/.test(e.message)) throw new Error(`FALHOU: ${msg} (erro inesperado: ${e.message})`);
    passed++;
    console.log('✓', msg, '→', e.message.split('\n')[0]);
  }
}
const DENIED = /permission denied/;

// --- Estrutura ---------------------------------------------------------------
const noRls = await q(`select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
                        where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`);
ok(noRls.length === 0, `todas as tabelas públicas têm RLS ligada${noRls.length ? ': ' + noRls.map((r) => r.relname).join(', ') : ''}`);

const noPath = await q(`select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                         where n.nspname = 'public' and p.prokind = 'f'
                           and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
                           and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`);
ok(noPath.length === 0, `todas as funções têm search_path fixo${noPath.length ? ': ' + noPath.map((r) => r.proname).join(', ') : ''}`);

const anonDefiner = await q(`select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                              where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')`);
const allowedAnon = new Set([
  'business_is_active(uuid)', 'business_is_visible(uuid)', 'owns_business(uuid)', 'client_has_appointment(uuid)',
  'business_has_feature(uuid,text)', 'get_busy_slots(uuid,timestamp with time zone,timestamp with time zone)',
  'get_busy_slots_by_professional(uuid,timestamp with time zone,timestamp with time zone)',
  'get_blocked_slots(uuid,timestamp with time zone,timestamp with time zone)', 'list_booking_professionals(uuid)',
]);
const extra = anonDefiner.map((r) => r.f).filter((f) => !allowedAnon.has(f));
ok(extra.length === 0, `visitante só executa as funções "security definer" previstas${extra.length ? ': ' + extra.join(', ') : ''}`);

const bucket = (await q(`select * from storage.buckets where id = 'logos'`))[0];
ok(bucket.file_size_limit === 2097152n || Number(bucket.file_size_limit) === 2097152, 'logos: limite de 2 MB');
ok(bucket.allowed_mime_types.join(',') === 'image/png,image/jpeg,image/webp', 'logos: só PNG, JPEG e WebP');

// --- Dados ------------------------------------------------------------------
const user = async (email, name, role, phone = null) =>
  (await q(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, JSON.stringify({ full_name: name, role, phone })]))[0].id;
const cli = await user('carla@x.com', 'Carla', 'client', '11911110000');
const cli2 = await user('diego@x.com', 'Diego', 'client', '11922220000');
const own = await user('edu@x.com', 'Edu', 'business', '11933330000');
const own2 = await user('gil@x.com', 'Gil', 'business', '11944440000');

const [{ id: biz }] = await as(own, () =>
  q(`insert into businesses (owner_id, name, city, is_published, slot_interval_min) values ($1, 'Clínica Edu', 'São Paulo', true, 30) returning id`, [own]),
);
const [{ id: biz2 }] = await as(own2, () => q(`insert into businesses (owner_id, name, city) values ($1, 'Oficina Gil', 'São Paulo') returning id`, [own2]));
for (const [o, b] of [[own, biz], [own2, biz2]]) {
  await as(o, () =>
    q(`insert into business_hours (business_id, weekday, closed, opens, closes)
       select $1, d, false, '08:00'::time, '20:00'::time from generate_series(0,6) d`, [b]),
  );
}
const [{ id: svc }] = await as(own, () => q(`insert into services (business_id, name, duration_min, price_cents) values ($1, 'Consulta', 30, 10000) returning id`, [biz]));

const base = (await q(`select ((date_trunc('day', now() at time zone 'America/Sao_Paulo') + interval '2 days 10 hours') at time zone 'America/Sao_Paulo') as t`))[0].t;
const at = (mins) => new Date(new Date(base).getTime() + mins * 60000).toISOString();
const book = (who, startIso, notes = '') =>
  as(who, () =>
    q(`insert into appointments (business_id, service_id, client_id, starts_at, ends_at, notes)
       values ($1,$2,$3,$4,$4::timestamptz + interval '1 minute',$5) returning *`, [biz, svc, who, startIso, notes]),
  );
const [apCarla] = await book(cli, at(0), 'Tenho alergia a látex');
ok(apCarla.status === 'confirmed' && apCarla.client_record_id && apCarla.professional_id, 'agendar continua funcionando depois da 0008 (triggers rodam)');
const [apDiego] = await book(cli2, at(60));
const [carlaRec] = await as(own, () => q(`select * from clients where id=$1`, [apCarla.client_record_id]));
ok(carlaRec && carlaRec.profile_id === cli, 'cadastro do cliente é ligado à conta pelo agendamento');
await as(own, () => q(`update clients set notes='Paciente sensível' where id=$1`, [carlaRec.id]));
await as(own, () => q(`insert into time_blocks (business_id, kind, starts_at, ends_at, reason) values ($1,'slot',$2,$3,'Consulta médica particular')`, [biz, at(180), at(240)]));
await as(own2, () => q(`insert into time_blocks (business_id, kind, starts_at, ends_at, reason) values ($1,'slot',$2,$3,'Viagem')`, [biz2, at(180), at(240)]));

// --- Visitante sem login (anon) ---------------------------------------------
for (const t of ['profiles', 'appointments', 'clients', 'time_blocks', 'subscriptions', 'professionals', 'trial_claims']) {
  await nothing(as(null, () => q(`select * from ${t}`)), `visitante não lê ${t}`);
}
const pubBiz = await as(null, () => q(`select id from businesses`));
ok(pubBiz.length === 1 && pubBiz[0].id === biz, 'visitante só vê empresa publicada e ativa');
await fails(as(null, () => q(`select * from client_history($1)`, [carlaRec.id])), DENIED, 'visitante não executa client_history');
await fails(as(null, () => q(`select * from premium_appointments($1, now() - interval '1 year', now() + interval '1 year', 'exportar')`, [biz])), DENIED, 'visitante não executa premium_appointments');
await fails(as(null, () => q(`select business_month_usage($1)`, [biz])), DENIED, 'visitante não executa business_month_usage');
await fails(as(null, () => q(`select slug_is_available('clinica-edu')`)), DENIED, 'visitante não executa slug_is_available');
await fails(as(null, () => q(`select business_plan($1)`, [biz])), DENIED, 'visitante não executa business_plan');
await fails(as(null, () => q(`select * from bookable_professionals($1)`, [biz2])), DENIED, 'visitante não executa bookable_professionals');
await fails(as(null, () => q(`select handle_new_user()`)), /permission denied|trigger/, 'visitante não executa funções de trigger');

const busy = await as(null, () => q(`select * from get_busy_slots($1,$2,$3)`, [biz, at(-60), at(300)]));
ok(busy.length === 2 && Object.keys(busy[0]).join(',') === 'starts_at,ends_at', 'horários ocupados: só início e fim, sem quem agendou');
const byPro = await as(null, () => q(`select * from get_busy_slots_by_professional($1,$2,$3)`, [biz, at(-60), at(300)]));
ok(byPro.length === 2 && !Object.keys(byPro[0]).some((k) => /client|phone|notes|name/.test(k)), 'ocupados por profissional: sem dados do cliente');
const blocked = await as(null, () => q(`select * from get_blocked_slots($1,$2,$3)`, [biz, at(-60), at(300)]));
ok(blocked.length === 1 && !('reason' in blocked[0]), 'bloqueios: visitante vê o horário, nunca o motivo');
ok((await as(null, () => q(`select * from get_blocked_slots($1,$2,$3)`, [biz2, at(-60), at(300)]))).length === 0, 'empresa não publicada: visitante não vê os bloqueios');
ok((await as(null, () => q(`select * from list_booking_professionals($1)`, [biz2]))).length === 0, 'empresa não publicada: visitante não vê os profissionais');
ok((await as(own2, () => q(`select * from get_blocked_slots($1,$2,$3)`, [biz2, at(-60), at(300)]))).length === 1, 'o dono vê os bloqueios da própria empresa não publicada');

await as(own, () => q(`update businesses set is_published=false where id=$1`, [biz]));
ok((await as(null, () => q(`select * from get_busy_slots($1,$2,$3)`, [biz, at(-60), at(300)]))).length === 0, 'empresa despublicada: visitante não vê horários ocupados');
ok((await as(null, () => q(`select * from get_busy_slots_by_professional($1,$2,$3)`, [biz, at(-60), at(300)]))).length === 0, 'empresa despublicada: idem por profissional');
ok((await as(own, () => q(`select * from get_busy_slots($1,$2,$3)`, [biz, at(-60), at(300)]))).length === 2, 'o dono continua vendo os ocupados');
await as(own, () => q(`update businesses set is_published=true where id=$1`, [biz]));

await fails(as(null, () => q(`insert into appointments (business_id, service_id, client_id, starts_at, ends_at) values ($1,$2,$3,$4,$4)`, [biz, svc, cli, at(300)])), DENIED, 'visitante não cria agendamento');
await fails(as(null, () => q(`update businesses set name='Hackeada' where id=$1`, [biz])), DENIED, 'visitante não altera empresa');

// --- Cliente x cliente -------------------------------------------------------
const diegoSees = await as(cli2, () => q(`select * from appointments`));
ok(diegoSees.length === 1 && diegoSees[0].id === apDiego.id, 'cliente só vê os próprios agendamentos');
ok((await as(cli2, () => q(`select * from profiles`))).every((p) => p.id === cli2), 'cliente só lê o próprio perfil (telefone dos outros não)');
await nothing(as(cli2, () => q(`select * from clients`)), 'cliente não lê o cadastro de clientes da empresa (observações)');
await nothing(as(cli2, () => q(`select * from time_blocks`)), 'cliente não lê os bloqueios com motivo');
await nothing(as(cli2, () => q(`select * from subscriptions`)), 'cliente não lê assinaturas');
await as(cli2, () => q(`update appointments set status='cancelled' where id=$1`, [apCarla.id]));
ok((await q(`select status from appointments where id=$1`, [apCarla.id]))[0].status === 'confirmed', 'cliente não cancela agendamento de outro');
await fails(as(cli, () => q(`update appointments set professional_id=null where id=$1`, [apCarla.id])), /status/, 'cliente não troca o profissional do próprio agendamento');
await fails(as(cli, () => q(`update appointments set client_record_id=null where id=$1`, [apCarla.id])), /status/, 'cliente não troca o cadastro vinculado');
await fails(as(cli, () => q(`update profiles set role='business' where id=$1`, [cli])), /tipo de conta/, 'cliente não vira empresa');
await fails(as(cli, () => q(`insert into businesses (owner_id, name) values ($1, 'Falsa')`, [cli])), /Apenas contas de empresa/, 'cliente não cadastra empresa');
await fails(as(cli, () => q(`insert into profiles (id, full_name, role) values (gen_random_uuid(), 'X', 'business')`)), DENIED, 'ninguém cria perfil pela API');

// --- Empresa x empresa -------------------------------------------------------
await nothing(as(own2, () => q(`select * from appointments where business_id=$1`, [biz])), 'outra empresa não lê os agendamentos');
await nothing(as(own2, () => q(`select * from clients where business_id=$1`, [biz])), 'outra empresa não lê os clientes e observações');
await nothing(as(own2, () => q(`select * from time_blocks where business_id=$1`, [biz])), 'outra empresa não lê os bloqueios');
await nothing(as(own2, () => q(`select * from professionals where business_id=$1`, [biz])), 'outra empresa não lê a tabela de profissionais');
await nothing(as(own2, () => q(`select * from subscriptions where business_id=$1`, [biz])), 'outra empresa não lê a assinatura');
ok((await as(own2, () => q(`select * from client_history($1)`, [carlaRec.id]))).length === 0, 'outra empresa não tira o histórico do cliente');
await fails(as(own2, () => q(`select * from premium_appointments($1, now() - interval '1 year', now() + interval '1 year', 'exportar')`, [biz])), /Sem permissão/, 'outra empresa não exporta a agenda alheia');
ok((await as(own2, () => q(`select business_month_usage($1) n`, [biz])))[0].n === 0, 'outra empresa não vê o uso do mês');
await as(own2, () => q(`update appointments set status='cancelled' where id=$1`, [apCarla.id]));
await as(own2, () => q(`update businesses set name='Hackeada', is_published=false where id=$1`, [biz]));
await as(own2, () => q(`update clients set notes='x' where id=$1`, [carlaRec.id]));
await as(own2, () => q(`delete from time_blocks where business_id=$1`, [biz]));
const after = await q(`select (select status from appointments where id=$1) s, (select name from businesses where id=$2) n,
                              (select notes from clients where id=$3) c, (select count(*)::int from time_blocks where business_id=$2) t`, [apCarla.id, biz, carlaRec.id]);
ok(after[0].s === 'confirmed' && after[0].n === 'Clínica Edu' && after[0].c === 'Paciente sensível' && after[0].t === 1, 'outra empresa não altera nada da empresa alheia');
await fails(as(own2, () => q(`update businesses set owner_id=$1 where id=$2`, [own, biz2])), /row-level security/, 'empresa não troca o dono (owner_id)');

// --- Plano e assinatura ------------------------------------------------------
await fails(as(own, () => q(`update subscriptions set plan='premium', status='active', current_period_end=now()+interval '10 years' where business_id=$1`, [biz])), DENIED, 'dono não muda o próprio plano/assinatura');
await fails(as(own, () => q(`insert into subscriptions (business_id, status, plan) values ($1,'active','premium')`, [biz])), DENIED, 'dono não cria assinatura');
await fails(as(own, () => q(`delete from trial_claims`)), DENIED, 'dono não apaga o registro de teste grátis usado');
await fails(as(own, () => q(`truncate appointments`)), DENIED, 'ninguém usa TRUNCATE pela API');

// --- Cadastro de clientes: vínculo com a conta -------------------------------
await fails(as(own, () => q(`insert into clients (business_id, name, profile_id) values ($1,'Falso',$2)`, [biz, cli2])), /vínculo/, 'dono não liga cadastro à conta de outra pessoa');
const [manual] = await as(own, () => q(`insert into clients (business_id, name, phone) values ($1,'Helena','11955550000') returning *`, [biz]));
await fails(as(own, () => q(`update clients set profile_id=$2 where id=$1`, [manual.id, cli2])), /vínculo/, 'dono não troca o vínculo de um cadastro');
await as(own, () => q(`update clients set profile_id=null where id=$1`, [carlaRec.id]));
ok((await q(`select profile_id from clients where id=$1`, [carlaRec.id]))[0].profile_id === null, 'dono pode desvincular um cadastro');

// --- Limites e logo ----------------------------------------------------------
await fails(as(own, () => q(`update businesses set logo_url='javascript:alert(1)' where id=$1`, [biz])), /logo_url_https/, 'logo só com endereço https');
await as(own, () => q(`update businesses set logo_url='https://exemplo.supabase.co/storage/v1/object/public/logos/a.png' where id=$1`, [biz]));
ok(true, 'logo https é aceita');
await fails(book(cli, at(300), 'x'.repeat(1001)), /notes_len/, 'observação do agendamento tem limite de tamanho');

console.log(`\nTODOS OS ${passed} TESTES DE SEGURANÇA PASSARAM`);
