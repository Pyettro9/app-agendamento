// Testes do plano Profissional (0006_profissional.sql): node scripts/test-db-profissional.mjs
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
await run('0003_plans.sql');
await db.exec(`
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public, auth to anon, authenticated, service_role;
grant all on storage.objects to authenticated;
`);
console.log('✓ migrações 0001–0003 rodaram sem erro');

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

const grants = () => db.exec(`
grant all on all tables in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public to anon, authenticated, service_role;
`);
const setPlan = (b, plan) =>
  q(`update subscriptions set status='active', provider='manual', current_period_end=now()+interval '30 days', plan=$2 where business_id=$1`, [b, plan]);

// --- Dados antes da migração 0006 --------------------------------------------
const user = async (email, name, role, phone = null) =>
  (await q(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, JSON.stringify({ full_name: name, role, phone })]))[0].id;
const cli = await user('c@x.com', 'Carla', 'client', '119');
const cli2 = await user('d@x.com', 'Diego', 'client');
const cli3 = await user('f@x.com', 'Fábio', 'client');
const own = await user('e@x.com', 'Edu', 'business');
const own2 = await user('g@x.com', 'Gil', 'business');

const [{ id: biz }] = await as(own, () => q(`insert into businesses (owner_id, name, city, is_published, slot_interval_min) values ($1, 'Clínica Teste', 'São Paulo', true, 30) returning id`, [own]));
await as(own, () =>
  q(`insert into business_hours (business_id, weekday, closed, opens, closes)
     select $1, d, false, '08:00'::time, '20:00'::time from generate_series(0,6) d`, [biz]),
);
const [{ id: svc }] = await as(own, () => q(`insert into services (business_id, name, duration_min) values ($1, 'Consulta', 30) returning id`, [biz]));
const [{ id: svc2 }] = await as(own, () => q(`insert into services (business_id, name, duration_min) values ($1, 'Exame', 30) returning id`, [biz]));

const base = (await q(`select ((date_trunc('day', now() at time zone 'America/Sao_Paulo') + interval '2 days 10 hours') at time zone 'America/Sao_Paulo') as t`))[0].t;
const at = (mins) => new Date(new Date(base).getTime() + mins * 60000).toISOString();
const book = (who, startIso, { service = svc, pro = null } = {}) =>
  as(who, () =>
    q(`insert into appointments (business_id, service_id, client_id, starts_at, ends_at, professional_id)
       values ($1,$2,$3,$4,$4::timestamptz + interval '1 minute',$5) returning *`, [biz, service, who, startIso, pro]),
  );
const [old1] = await as(cli, () => q(`insert into appointments (business_id, service_id, client_id, starts_at, ends_at) values ($1,$2,$3,$4,$4) returning *`, [biz, svc, cli, at(0)]));

// --- Migração 0006 -----------------------------------------------------------
await run('0006_profissional.sql');
await grants();
console.log('✓ 0006_profissional.sql rodou sem erro');
await run('0006_profissional.sql');
console.log('✓ 0006 pode rodar de novo (idempotente)');
await run('0007_premium.sql');
await grants();

const pros = await q(`select * from professionals where business_id=$1`, [biz]);
ok(pros.length === 1 && pros[0].name === 'Clínica Teste', 'empresa existente ganha 1 profissional padrão');
const o1 = (await q(`select professional_id, client_record_id from appointments where id=$1`, [old1.id]))[0];
ok(o1.professional_id === pros[0].id, 'agendamento antigo fica com o profissional padrão');
const c1 = (await q(`select * from clients where id=$1`, [o1.client_record_id]))[0];
ok(c1 && c1.name === 'Carla' && c1.profile_id === cli, 'cadastro de clientes preenchido com quem já agendou');

const [{ id: biz2 }] = await as(own2, () => q(`insert into businesses (owner_id, name) values ($1, 'Outra') returning id`, [own2]));
ok((await q(`select count(*)::int n from professionals where business_id=$1`, [biz2]))[0].n === 1, 'empresa nova ganha profissional padrão');

// --- Limite de profissionais pelo plano --------------------------------------
const addPro = (name, extra = {}) =>
  as(own, () => q(`insert into professionals (business_id, name, service_ids) values ($1, $2, $3) returning *`, [biz, name, extra.services ?? null]));
await setPlan(biz, 'essencial');
await fails(addPro('Bia'), /permite até 1/, 'Essencial: só 1 profissional');
await setPlan(biz, 'profissional');
const [bia] = await addPro('Bia');
const [caio] = await addPro('Caio', { services: [svc2] });
await fails(addPro('Davi'), /permite até 3/, 'Profissional: até 3 profissionais');
await as(own, () => q(`update professionals set active=false where id=$1`, [caio.id]));
const [davi] = await addPro('Davi');
ok(!!davi, 'desativar libera a vaga');
await fails(as(own, () => q(`update professionals set active=true where id=$1`, [caio.id])), /permite até 3/, 'reativar respeita o limite');
await as(own, () => q(`update professionals set active=false where id=$1`, [davi.id]));
await as(own, () => q(`update professionals set active=true where id=$1`, [caio.id]));
await setPlan(biz, 'premium');
const [eva] = await addPro('Eva');
ok(!!eva, 'Premium: ilimitado');
await as(own, () => q(`update professionals set active=false where id=$1`, [eva.id]));
await setPlan(biz, 'profissional');
ok((await as(own2, () => q(`select * from professionals where business_id=$1`, [biz]))).length === 0, 'outro dono não vê profissionais alheios');
await fails(as(own2, () => q(`insert into professionals (business_id, name) values ($1, 'X')`, [biz])), /row-level security|Sem permissão/, 'outro dono não cria profissional');

// --- Agenda por profissional -------------------------------------------------
const pub = await as(null, () => q(`select * from list_booking_professionals($1)`, [biz]));
ok(pub.length === 3, 'público vê os profissionais ativos para agendar');
const [x1] = await book(cli2, at(0), { pro: bia.id });
ok(x1.professional_id === bia.id, 'cliente escolhe o profissional');
await fails(book(cli3, at(0), { pro: bia.id }), /appointments_no_overlap/, 'mesmo profissional no mesmo horário: bloqueado');
await fails(book(cli3, at(0), { pro: caio.id }), /Profissional inválido/, 'profissional que não atende o serviço: bloqueado');
await fails(book(cli3, at(0)), /ocupado/, '"qualquer um" sem ninguém livre que atenda o serviço: bloqueado');
const [x2] = await book(cli3, at(0), { service: svc2 });
ok(x2.professional_id === caio.id, '"qualquer um" escolhe o profissional livre que atende o serviço');
const busy = await as(null, () => q(`select * from get_busy_slots_by_professional($1,$2,$3)`, [biz, at(-60), at(60)]));
ok(busy.length === 3 && busy.every((b) => b.professional_id) && !('client_id' in busy[0]), 'ocupados por profissional, sem dados do cliente');
await fails(as(cli2, () => q(`update appointments set professional_id=$2 where id=$1`, [x1.id, pros[0].id])), /status/, 'cliente não troca o profissional');

await setPlan(biz, 'essencial');
ok((await as(null, () => q(`select * from list_booking_professionals($1)`, [biz]))).length === 1, 'sem "varios_profissionais" só o padrão recebe agendamentos');
await fails(book(cli2, at(60), { pro: bia.id }), /Profissional inválido/, 'Essencial: não agenda com profissional extra');
await setPlan(biz, 'profissional');

// --- Cadastro de clientes ----------------------------------------------------
const cl2 = (await q(`select * from clients where business_id=$1 and profile_id=$2`, [biz, cli2]))[0];
ok(cl2 && cl2.name === 'Diego' && x1.client_record_id === cl2.id, 'agendamento cria/vincula o cadastro do cliente');
await as(own, () => q(`update clients set name='Diego Souza', notes='Prefere manhã' where id=$1`, [cl2.id]));
const [x3] = await book(cli2, at(120));
const cl2b = (await q(`select * from clients where id=$1`, [cl2.id]))[0];
ok(cl2b.name === 'Diego Souza' && x3.client_record_id === cl2.id, 'novo agendamento não sobrescreve o que o dono editou');
ok((await as(own, () => q(`select * from clients where business_id=$1`, [biz]))).length === 3, 'dono lê os clientes');
ok((await as(own2, () => q(`select * from clients where business_id=$1`, [biz]))).length === 0, 'outro dono não lê os clientes');
ok((await as(cli2, () => q(`select * from clients`))).length === 0, 'cliente não lê o cadastro');
const [manual] = await as(own, () => q(`insert into clients (business_id, name, phone) values ($1, 'Helena', '11911112222') returning *`, [biz]));
ok(!!manual, 'dono cadastra cliente manualmente');
const hist = await as(own, () => q(`select * from client_history($1)`, [cl2.id]));
ok(hist.length === 2, 'histórico do cliente');
ok((await as(own2, () => q(`select * from client_history($1)`, [cl2.id]))).length === 0, 'outro dono não vê o histórico');

await setPlan(biz, 'essencial');
ok((await as(own, () => q(`select * from clients where business_id=$1`, [biz]))).length === 0, 'Essencial: cadastro de clientes bloqueado');
ok((await as(own, () => q(`select * from client_history($1)`, [cl2.id]))).length === 0, 'Essencial: histórico bloqueado');

// --- Presença ----------------------------------------------------------------
await q(`update appointments set starts_at = now() - interval '1 hour', ends_at = now() - interval '30 minutes' where id=$1`, [x3.id]);
await fails(as(own, () => q(`update appointments set status='no_show' where id=$1`, [x3.id])), /plano Profissional/, 'Essencial: marcar falta bloqueado');
await setPlan(biz, 'profissional');
await as(own, () => q(`update appointments set status='no_show' where id=$1`, [x3.id]));
ok((await q(`select status from appointments where id=$1`, [x3.id]))[0].status === 'no_show', 'Profissional: marca "faltou"');
await as(own, () => q(`update appointments set status='completed' where id=$1`, [x1.id]));
ok((await q(`select status from appointments where id=$1`, [x1.id]))[0].status === 'completed', 'Profissional: marca "compareceu"');

console.log(`\nTODOS OS ${passed} TESTES DO PLANO PROFISSIONAL PASSARAM`);
