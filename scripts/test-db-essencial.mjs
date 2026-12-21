// Testes do plano Essencial (slug, bloqueios, limite do mês) num Postgres embutido:
//   node scripts/test-db-essencial.mjs
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import { existsSync, readFileSync } from 'node:fs';

const root = process.argv[2] ?? new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const db = new PGlite({ extensions: { btree_gist } });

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

// Empresa criada ANTES da migração do Essencial precisa ganhar slug.
const [{ id: oldOwner }] = (await db.query(`insert into auth.users (email, raw_user_meta_data) values ('o@x.com', '{"full_name":"Old","role":"business"}') returning id`)).rows;
await db.query(`insert into businesses (owner_id, name, city, is_published) values ($1, 'Clínica São João', 'SP', true)`, [oldOwner]);


await run('0005_essencial.sql');
// Roda as migrações seguintes para testar o Essencial com tudo junto.
await run('0006_profissional.sql');
await run('0007_premium.sql');
await db.exec(`
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant all on all tables in schema public to anon, authenticated, service_role;
grant all on all sequences in schema public to anon, authenticated, service_role;
grant execute on all functions in schema public, auth to anon, authenticated, service_role;
`);
console.log('✓ migrações rodaram sem erro');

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

ok((await q(`select slug from businesses where owner_id=$1`, [oldOwner]))[0].slug === 'clinica-sao-joao', 'empresa antiga ganha slug a partir do nome');

const [{ id: cli }] = await q(`insert into auth.users (email, raw_user_meta_data) values ('c@x.com', '{"full_name":"Carla","role":"client","phone":"119"}') returning id`);
const [{ id: own }] = await q(`insert into auth.users (email, raw_user_meta_data) values ('e@x.com', '{"full_name":"Edu","role":"business"}') returning id`);
const [{ id: own2 }] = await q(`insert into auth.users (email, raw_user_meta_data) values ('f@x.com', '{"full_name":"Fê","role":"business"}') returning id`);

const [b1] = await as(own, () => q(`insert into businesses (owner_id, name, city, is_published, slot_interval_min) values ($1, 'Barbearia do Zé', 'SP', true, 30) returning id, slug`, [own]));
const biz = b1.id;
ok(b1.slug === 'barbearia-do-ze', 'slug gerado: barbearia-do-ze');
const [b2] = await as(own2, () => q(`insert into businesses (owner_id, name, city, is_published) values ($1, 'Barbearia do Ze', 'SP', true) returning id, slug`, [own2]));
ok(b2.slug === 'barbearia-do-ze-2', 'nome repetido ganha sufixo: barbearia-do-ze-2');

await fails(as(own2, () => q(`update businesses set slug='barbearia-do-ze' where id=$1`, [b2.id])), /unique|duplicate/, 'não deixa usar o link de outra empresa');
await fails(as(own2, () => q(`update businesses set slug='Com Espaço' where id=$1`, [b2.id])), /slug_format/, 'link com caractere inválido é recusado');
await fails(as(own2, () => q(`update businesses set brand_color='vermelho' where id=$1`, [b2.id])), /brand_color/, 'cor inválida é recusada');
await as(own2, () => q(`update businesses set slug='ze-cortes', brand_color='#AA3300' where id=$1`, [b2.id]));
ok((await q(`select slug from businesses where id=$1`, [b2.id]))[0].slug === 'ze-cortes', 'dono troca o próprio link');
ok((await as(own, () => q(`select slug_is_available('ze-cortes') v`)))[0].v === false, 'slug_is_available: link de outro está ocupado');
ok((await as(own, () => q(`select slug_is_available('barbearia-do-ze') v`)))[0].v === true, 'slug_is_available: o próprio link conta como livre');
ok((await as(null, () => q(`select id from businesses where slug='barbearia-do-ze'`))).length === 1, 'visitante acha a empresa pelo link');

await as(own, () =>
  q(`insert into business_hours (business_id, weekday, closed, opens, closes)
     select $1, d, d = 0, case when d=0 then null else '09:00'::time end, case when d=0 then null else '18:00'::time end
     from generate_series(0,6) d`, [biz]),
);
const [{ id: svc }] = await as(own, () => q(`insert into services (business_id, name, duration_min) values ($1, 'Corte', 30) returning id`, [biz]));

const monday10 = (await q(`select ((date_trunc('week', now() at time zone 'America/Sao_Paulo') + interval '7 days 10 hours') at time zone 'America/Sao_Paulo') as t`))[0].t;
const at = (mins) => new Date(new Date(monday10).getTime() + mins * 60000).toISOString();
const book = (who, startIso) =>
  as(who, () => q(`insert into appointments (business_id, service_id, client_id, starts_at, ends_at) values ($1,$2,$3,$4,$4::timestamptz + interval '1 minute') returning *`, [biz, svc, who, startIso]));

// --- Bloqueios --------------------------------------------------------------
await as(own, () => q(`insert into time_blocks (business_id, kind, starts_at, ends_at, reason) values ($1, 'slot', $2, $3, 'Dentista')`, [biz, at(0), at(60)]));
await fails(book(cli, at(30)), /bloqueado/, 'não agenda em horário bloqueado');
const [okAppt] = await book(cli, at(60));
ok(okAppt.status === 'confirmed', 'agenda logo depois do bloqueio');
await fails(as(cli, () => q(`insert into time_blocks (business_id, starts_at, ends_at) values ($1, $2, $3)`, [biz, at(120), at(180)])), /row-level security/, 'cliente não cria bloqueio');
ok((await as(cli, () => q(`select * from time_blocks`))).length === 0, 'cliente não vê os bloqueios (nem o motivo)');
ok((await as(own2, () => q(`select * from time_blocks`))).length === 0, 'outra empresa não vê os bloqueios');
const pub = await as(null, () => q(`select * from get_blocked_slots($1, $2, $3)`, [biz, at(-600), at(600)]));
ok(pub.length === 1 && !('reason' in pub[0]), 'visitante vê só início/fim do bloqueio');

// folga: dia inteiro de terça
await as(own, () => q(`insert into time_blocks (business_id, kind, starts_at, ends_at) values ($1, 'day', $2, $3)`, [biz, at(24 * 60 - 600), at(48 * 60 - 600)]));
await fails(book(cli, at(24 * 60)), /bloqueado/, 'não agenda em dia de folga');

// dono apaga o bloqueio e o horário volta
await as(own, () => q(`delete from time_blocks where business_id=$1 and kind='slot'`, [biz]));
await book(cli, at(0));
ok(true, 'bloqueio apagado libera o horário');

// --- Limite do mês (Essencial = 100) ----------------------------------------
await q(`update subscriptions set status='active', plan='essencial', current_period_end=now()+interval '30 days' where business_id=$1`, [biz]);
const used = (await as(own, () => q(`select business_month_usage($1, $2) n`, [biz, at(0)])))[0].n;
ok(used === 2, `business_month_usage conta os agendamentos do mês (${used})`);
ok((await as(cli, () => q(`select business_month_usage($1, $2) n`, [biz, at(0)])))[0].n === 0, 'só o dono vê o uso do mês');
// preenche até 100 direto no banco (com os triggers desligados, só para o teste)
await db.exec(`alter table appointments disable trigger user;`);
const monthStart = (await q(`select (date_trunc('month', $1::timestamptz at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo') t`, [at(0)]))[0].t;
for (let i = 0; i < 98; i++) {
  const s = new Date(new Date(monthStart).getTime() + i * 3600000 + 30 * 60000);
  // pula o período dos agendamentos já existentes
  await q(`insert into appointments (business_id, service_id, client_id, service_name, client_name, starts_at, ends_at, status) values ($1,$2,$3,'Corte','X',$4,$5,'confirmed')`, [biz, svc, cli, s.toISOString(), new Date(s.getTime() + 60000).toISOString()]);
}
await db.exec(`alter table appointments enable trigger user;`);
ok((await as(own, () => q(`select business_month_usage($1, $2) n`, [biz, at(0)])))[0].n === 100, 'empresa chegou a 100 no mês');
await fails(book(cli, at(180)), /limite de 100 agendamentos/, 'o 101º agendamento do mês é recusado no Essencial');

await q(`update subscriptions set plan='profissional' where business_id=$1`, [biz]);
await book(cli, at(180));
ok(true, 'no Profissional não há limite');

console.log(`\nTODOS OS ${passed} TESTES DO ESSENCIAL PASSARAM`);
