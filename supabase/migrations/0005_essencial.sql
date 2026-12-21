-- =====================================================================
-- Plano Essencial
--  * link próprio da empresa (slug) e cor da marca;
--  * bloqueios de horário, folgas e feriados (time_blocks);
--  * limite de agendamentos por mês (plan_max_appointments_month, 0003).
-- Não altera prepare_appointment: as regras novas entram num trigger extra.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Link próprio (agendacerta.app/e/<slug>) e cor da marca
-- ---------------------------------------------------------------------
alter table public.businesses add column if not exists slug text;
alter table public.businesses add column if not exists brand_color text;

alter table public.businesses drop constraint if exists businesses_slug_format;
alter table public.businesses add constraint businesses_slug_format
  check (slug ~ '^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$');

alter table public.businesses drop constraint if exists businesses_brand_color_format;
alter table public.businesses add constraint businesses_brand_color_format
  check (brand_color is null or brand_color ~ '^#[0-9A-Fa-f]{6}$');

-- "Barbearia do Zé" -> "barbearia-do-ze"
create or replace function public.slugify(t text)
returns text language sql immutable as $$
  select trim(both '-' from regexp_replace(
    lower(translate(coalesce(t, ''),
      'áàâãäåéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÅÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ',
      'aaaaaaeeeeiiiiooooouuuucnaaaaaaeeeeiiiiooooouuuucn')),
    '[^a-z0-9]+', '-', 'g'));
$$;

-- Sem slug informado: gera um a partir do nome (com -2, -3... se já existir).
create or replace function public.set_business_slug()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  base text;
  cand text;
  n int := 1;
begin
  if new.slug is not null and btrim(new.slug) <> '' then
    new.slug := lower(btrim(new.slug));
    return new;
  end if;
  base := trim(both '-' from left(public.slugify(new.name), 34));
  if length(base) < 3 then base := 'empresa'; end if;
  cand := base;
  while exists (select 1 from public.businesses b where b.slug = cand and b.id <> new.id) loop
    n := n + 1;
    cand := base || '-' || n;
  end loop;
  new.slug := cand;
  return new;
end $$;

drop trigger if exists before_business_slug on public.businesses;
create trigger before_business_slug
  before insert or update on public.businesses
  for each row execute function public.set_business_slug();

-- Empresas que já existiam ganham um slug.
update public.businesses set slug = null where slug is null;
alter table public.businesses alter column slug set not null;
create unique index if not exists businesses_slug_key on public.businesses (slug);

-- O link está livre? (ignora a própria empresa de quem pergunta)
create or replace function public.slug_is_available(p_slug text)
returns boolean language sql stable security definer set search_path = public as $$
  select not exists (
    select 1 from public.businesses b
     where b.slug = lower(btrim(p_slug))
       and b.owner_id is distinct from auth.uid()
  );
$$;
grant execute on function public.slug_is_available(text) to authenticated;

-- ---------------------------------------------------------------------
-- Bloqueios: horário, dia inteiro (folga) ou feriado
-- ---------------------------------------------------------------------
create table if not exists public.time_blocks (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses(id) on delete cascade,
  kind         text not null default 'slot' check (kind in ('slot', 'day', 'holiday')),
  starts_at    timestamptz not null,
  ends_at      timestamptz not null,
  reason       text not null default '',
  created_at   timestamptz not null default now(),
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '31 days')
);
create index if not exists time_blocks_business_time_idx on public.time_blocks (business_id, starts_at);

alter table public.time_blocks enable row level security;

-- Só o dono vê e gerencia. O público usa get_blocked_slots (sem o motivo).
drop policy if exists "bloqueio: dono vê" on public.time_blocks;
create policy "bloqueio: dono vê" on public.time_blocks
  for select using (public.owns_business(business_id));
drop policy if exists "bloqueio: dono apaga" on public.time_blocks;
create policy "bloqueio: dono apaga" on public.time_blocks
  for delete using (public.owns_business(business_id));
drop policy if exists "bloqueio: dono cria" on public.time_blocks;
create policy "bloqueio: dono cria" on public.time_blocks
  for insert with check (public.owns_business(business_id) and public.business_has_feature(business_id, 'bloqueios'));
drop policy if exists "bloqueio: dono edita" on public.time_blocks;
create policy "bloqueio: dono edita" on public.time_blocks
  for update using (public.owns_business(business_id))
  with check (public.owns_business(business_id) and public.business_has_feature(business_id, 'bloqueios'));

-- Períodos bloqueados (só início e fim, sem o motivo).
create or replace function public.get_blocked_slots(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select t.starts_at, t.ends_at
    from public.time_blocks t
   where t.business_id = p_business
     and t.starts_at < p_to and t.ends_at > p_from
     and p_to - p_from <= interval '62 days'
   order by t.starts_at;
$$;
grant execute on function public.get_blocked_slots(uuid, timestamptz, timestamptz) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Regras extras ao criar agendamento: bloqueios e limite do mês.
-- Roda depois de prepare_appointment (triggers BEFORE rodam em ordem
-- alfabética e "before_appointment_insert" < "before_appointment_insert_essencial"),
-- então ends_at já está calculado.
-- ---------------------------------------------------------------------
create or replace function public.check_appointment_essencial()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  lim     int;
  used    int;
  m_local timestamp;
begin
  if exists (
    select 1 from public.time_blocks t
     where t.business_id = new.business_id
       and t.starts_at < new.ends_at and t.ends_at > new.starts_at
  ) then
    raise exception 'Este horário não está disponível (bloqueado pela empresa). Escolha outro.';
  end if;

  lim := public.plan_max_appointments_month(public.business_plan(new.business_id));
  if lim is not null then
    -- Evita que dois pedidos simultâneos passem juntos do limite.
    perform pg_advisory_xact_lock(hashtext('limite-mes:' || new.business_id::text));
    m_local := date_trunc('month', new.starts_at at time zone 'America/Sao_Paulo');
    select count(*) into used
      from public.appointments a
     where a.business_id = new.business_id
       and a.status <> 'cancelled'
       and a.starts_at >= (m_local at time zone 'America/Sao_Paulo')
       and a.starts_at <  ((m_local + interval '1 month') at time zone 'America/Sao_Paulo');
    if used >= lim then
      raise exception 'Esta empresa atingiu o limite de % agendamentos pelo app neste mês. Fale com ela pelo WhatsApp para marcar.', lim;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists before_appointment_insert_essencial on public.appointments;
create trigger before_appointment_insert_essencial
  before insert on public.appointments
  for each row execute function public.check_appointment_essencial();

-- Agendamentos do mês (para o painel mostrar "X de 100 este mês").
create or replace function public.business_month_usage(p_business uuid, p_month timestamptz default now())
returns int language sql stable security definer set search_path = public as $$
  select count(*)::int
    from public.appointments a
   where a.business_id = p_business
     and public.owns_business(p_business)
     and a.status <> 'cancelled'
     and a.starts_at >= (date_trunc('month', p_month at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo')
     and a.starts_at <  ((date_trunc('month', p_month at time zone 'America/Sao_Paulo') + interval '1 month') at time zone 'America/Sao_Paulo');
$$;
grant execute on function public.business_month_usage(uuid, timestamptz) to authenticated;
