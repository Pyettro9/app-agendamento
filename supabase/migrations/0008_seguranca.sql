-- =====================================================================
-- Auditoria de segurança (veja docs/auditoria-seguranca.md)
-- Não altera 0001–0007: só aperta permissões e regras por cima delas.
-- Pode rodar mais de uma vez.
--
-- Resumo:
--  1. Funções: ninguém de fora executa o que não precisa. No Supabase toda
--     função nova nasce executável por "anon" (visitante sem login) e
--     "authenticated"; aqui tiramos isso e devolvemos só o necessário.
--  2. Horários ocupados/bloqueados: só de empresa publicada e ativa (ou do dono).
--  3. Cadastro de clientes: o dono não liga um cadastro à conta de outra
--     pessoa (o vínculo é feito só pelo próprio agendamento).
--  4. Tabelas: visitante não grava nada; assinatura e "teste grátis usado"
--     só o servidor grava; TRUNCATE/TRIGGER/REFERENCES fora do alcance do app.
--  5. search_path fixo em todas as funções.
--  6. Logos: só imagens de até 2 MB; logo_url só https.
--  7. Limites de tamanho em textos livres (evita abuso).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 2. Horários ocupados / bloqueados: só de empresa visível (ou do dono)
-- ---------------------------------------------------------------------
create or replace function public.get_busy_slots(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select a.starts_at, a.ends_at
    from public.appointments a
   where a.business_id = p_business
     and (public.business_is_visible(p_business) or public.owns_business(p_business))
     and a.status in ('pending', 'confirmed')
     and a.starts_at < p_to and a.ends_at > p_from
     and p_to - p_from <= interval '31 days'
   order by a.starts_at;
$$;

create or replace function public.get_busy_slots_by_professional(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz, professional_id uuid)
language sql stable security definer set search_path = public, pg_temp as $$
  select a.starts_at, a.ends_at, a.professional_id
    from public.appointments a
   where a.business_id = p_business
     and (public.business_is_visible(p_business) or public.owns_business(p_business))
     and a.status in ('pending', 'confirmed')
     and a.starts_at < p_to and a.ends_at > p_from
     and p_to - p_from <= interval '31 days'
   order by a.starts_at;
$$;

create or replace function public.get_blocked_slots(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public, pg_temp as $$
  select t.starts_at, t.ends_at
    from public.time_blocks t
   where t.business_id = p_business
     and (public.business_is_visible(p_business) or public.owns_business(p_business))
     and t.starts_at < p_to and t.ends_at > p_from
     and p_to - p_from <= interval '62 days'
   order by t.starts_at;
$$;

-- ---------------------------------------------------------------------
-- 3. Vínculo cadastro do cliente <-> conta do app
-- Só o servidor (trigger do agendamento, que roda como dono do banco) liga
-- um cadastro a uma conta. Pelo app o dono pode criar/editar cadastros, mas
-- não apontar profile_id para a conta de outra pessoa. Pode só desvincular.
-- Não é security definer de propósito: current_user mostra quem chamou.
-- ---------------------------------------------------------------------
create or replace function public.guard_client_profile_link()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' and new.profile_id is not null then
      raise exception 'O vínculo com a conta do cliente é feito automaticamente quando ele agenda';
    end if;
    if tg_op = 'UPDATE' and new.profile_id is distinct from old.profile_id and new.profile_id is not null then
      raise exception 'O vínculo com a conta do cliente é feito automaticamente quando ele agenda';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists before_client_profile_link on public.clients;
create trigger before_client_profile_link
  before insert or update on public.clients
  for each row execute function public.guard_client_profile_link();

-- ---------------------------------------------------------------------
-- 1. Quem executa cada função
-- ---------------------------------------------------------------------
-- Primeiro tira de todo mundo (PUBLIC, anon e authenticated)...
-- (só as funções do app; as de extensões, como btree_gist, ficam como estão)
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f);
  end loop;
end $$;

-- ...e devolve só o necessário.
-- (a) Usadas dentro das regras de RLS: quem consulta a tabela precisa poder
--     executá-las. Só respondem sim/não e não expõem dados pessoais.
grant execute on function public.business_is_active(uuid)            to anon, authenticated;
grant execute on function public.business_is_visible(uuid)           to anon, authenticated;
grant execute on function public.owns_business(uuid)                 to anon, authenticated;
grant execute on function public.client_has_appointment(uuid)        to anon, authenticated;
grant execute on function public.business_has_feature(uuid, text)    to anon, authenticated;

-- (b) Página pública de agendamento: só horários e nomes, sem dados de clientes.
grant execute on function public.get_busy_slots(uuid, timestamptz, timestamptz)                 to anon, authenticated;
grant execute on function public.get_busy_slots_by_professional(uuid, timestamptz, timestamptz) to anon, authenticated;
grant execute on function public.get_blocked_slots(uuid, timestamptz, timestamptz)              to anon, authenticated;
grant execute on function public.list_booking_professionals(uuid)                               to anon, authenticated;

-- (c) Só com login (e cada uma confere se quem chama é o dono).
grant execute on function public.slug_is_available(text)                                         to authenticated;
grant execute on function public.business_month_usage(uuid, timestamptz)                         to authenticated;
grant execute on function public.client_history(uuid)                                            to authenticated;
grant execute on function public.premium_appointments(uuid, timestamptz, timestamptz, text)     to authenticated;

-- (d) Cálculos puros, sem acesso a dados.
grant execute on function public.plan_has_feature(text, text)          to anon, authenticated;
grant execute on function public.plan_max_professionals(text)          to anon, authenticated;
grant execute on function public.plan_max_appointments_month(text)     to anon, authenticated;
grant execute on function public.slugify(text)                         to anon, authenticated;

-- Ficam SEM acesso pelo app (só usadas por dentro, pelo servidor):
--   business_plan, bookable_professionals e todas as funções de trigger.
-- O servidor (service_role) continua podendo tudo.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and not exists (select 1 from pg_depend d where d.classid = 'pg_proc'::regclass and d.objid = p.oid and d.deptype = 'e')
  loop
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 5. search_path fixo em todas as funções (evita sequestro de nomes)
-- ---------------------------------------------------------------------
alter function public.handle_new_user()                                      set search_path = public, pg_temp;
alter function public.business_is_active(uuid)                               set search_path = public, pg_temp;
alter function public.handle_new_business()                                  set search_path = public, pg_temp;
alter function public.check_business_owner()                                 set search_path = public, pg_temp;
alter function public.prepare_appointment()                                  set search_path = public, pg_temp;
alter function public.guard_appointment_update()                             set search_path = public, pg_temp;
alter function public.client_has_appointment(uuid)                           set search_path = public, pg_temp;
alter function public.owns_business(uuid)                                    set search_path = public, pg_temp;
alter function public.business_is_visible(uuid)                              set search_path = public, pg_temp;
alter function public.guard_profile_role()                                   set search_path = public, pg_temp;
alter function public.business_plan(uuid)                                    set search_path = public, pg_temp;
alter function public.plan_has_feature(text, text)                           set search_path = public, pg_temp;
alter function public.business_has_feature(uuid, text)                       set search_path = public, pg_temp;
alter function public.plan_max_professionals(text)                           set search_path = public, pg_temp;
alter function public.plan_max_appointments_month(text)                      set search_path = public, pg_temp;
alter function public.slugify(text)                                          set search_path = public, pg_temp;
alter function public.set_business_slug()                                    set search_path = public, pg_temp;
alter function public.slug_is_available(text)                                set search_path = public, pg_temp;
alter function public.check_appointment_essencial()                          set search_path = public, pg_temp;
alter function public.business_month_usage(uuid, timestamptz)                set search_path = public, pg_temp;
alter function public.handle_new_business_professional()                     set search_path = public, pg_temp;
alter function public.check_professional_limit()                             set search_path = public, pg_temp;
alter function public.bookable_professionals(uuid)                           set search_path = public, pg_temp;
alter function public.list_booking_professionals(uuid)                       set search_path = public, pg_temp;
alter function public.prepare_appointment_profissional()                     set search_path = public, pg_temp;
alter function public.guard_appointment_update_profissional()                set search_path = public, pg_temp;
alter function public.client_history(uuid)                                   set search_path = public, pg_temp;
alter function public.touch_client()                                         set search_path = public, pg_temp;
alter function public.premium_appointments(uuid, timestamptz, timestamptz, text) set search_path = public, pg_temp;

-- ---------------------------------------------------------------------
-- 4. Permissões nas tabelas (além da RLS, que continua valendo)
-- ---------------------------------------------------------------------
-- Ninguém pelo app usa TRUNCATE (que ignora a RLS), TRIGGER ou REFERENCES.
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;
-- Visitante sem login não grava nada.
revoke insert, update, delete on all tables in schema public from anon;
-- Assinatura: o dono só lê; quem grava é a Edge Function (service_role).
revoke insert, update, delete on public.subscriptions from authenticated;
-- Registro de "teste grátis já usado": só o servidor.
revoke all on public.trial_claims from anon, authenticated;
-- Categorias: só leitura pelo app.
revoke insert, update, delete on public.categories from authenticated;
-- Perfis são criados pelo cadastro (trigger) e apagados com a conta.
revoke insert, delete on public.profiles from authenticated;

-- RLS ligada em todas as tabelas (garantia: já estava em 0001/0005/0006).
alter table public.profiles       enable row level security;
alter table public.categories     enable row level security;
alter table public.businesses     enable row level security;
alter table public.services       enable row level security;
alter table public.business_hours enable row level security;
alter table public.subscriptions  enable row level security;
alter table public.trial_claims   enable row level security;
alter table public.appointments   enable row level security;
alter table public.time_blocks    enable row level security;
alter table public.professionals  enable row level security;
alter table public.clients        enable row level security;

-- ---------------------------------------------------------------------
-- 6. Logos: só imagens pequenas; endereço da logo só https
-- ---------------------------------------------------------------------
update storage.buckets
   set file_size_limit = 2097152,                                   -- 2 MB
       allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp']
 where id = 'logos';

alter table public.businesses drop constraint if exists businesses_logo_url_https;
alter table public.businesses add constraint businesses_logo_url_https
  check (logo_url is null or logo_url ~ '^https://[^\s"''<>]+$') not valid;

-- ---------------------------------------------------------------------
-- 7. Tamanho máximo de textos livres (novos registros; antigos não são checados)
-- ---------------------------------------------------------------------
alter table public.appointments drop constraint if exists appointments_notes_len;
alter table public.appointments add constraint appointments_notes_len
  check (length(notes) <= 1000) not valid;

alter table public.clients drop constraint if exists clients_text_len;
alter table public.clients add constraint clients_text_len
  check (length(name) <= 200 and length(coalesce(phone, '')) <= 40 and length(notes) <= 4000) not valid;

alter table public.time_blocks drop constraint if exists time_blocks_reason_len;
alter table public.time_blocks add constraint time_blocks_reason_len
  check (length(reason) <= 300) not valid;

alter table public.businesses drop constraint if exists businesses_text_len;
alter table public.businesses add constraint businesses_text_len
  check (length(name) <= 200 and length(description) <= 2000 and length(address) <= 500) not valid;
