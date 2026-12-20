-- =====================================================================
-- Plano Profissional: vários profissionais, cadastro de clientes,
-- histórico por cliente, painel do dia e presença (compareceu / faltou).
-- Depende de 0001 (esquema) e 0003 (planos). Não altera aquelas migrações.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Profissionais (cada um com a própria agenda)
-- ---------------------------------------------------------------------
create table if not exists public.professionals (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses(id) on delete cascade,
  name         text not null check (length(trim(name)) between 1 and 80),
  active       boolean not null default true,
  -- Serviços que atende. null ou vazio = atende todos.
  service_ids  uuid[],
  sort         int not null default 0,
  created_at   timestamptz not null default now()
);
create index if not exists professionals_business_idx on public.professionals (business_id);

alter table public.appointments
  add column if not exists professional_id uuid references public.professionals(id) on delete set null;
create index if not exists appointments_professional_time_idx on public.appointments (professional_id, starts_at);

-- Toda empresa existente ganha 1 profissional padrão (com o nome da empresa)
-- e os agendamentos antigos passam a ser dele.
insert into public.professionals (business_id, name)
select b.id, left(b.name, 80)
  from public.businesses b
 where not exists (select 1 from public.professionals p where p.business_id = b.id);

update public.appointments a
   set professional_id = (select p.id from public.professionals p
                           where p.business_id = a.business_id
                           order by p.sort, p.created_at limit 1)
 where a.professional_id is null;

-- Empresa nova também ganha o profissional padrão.
create or replace function public.handle_new_business_professional()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.professionals (business_id, name) values (new.id, left(new.name, 80));
  return new;
end $$;

-- O nome ordena depois de on_business_created: a assinatura já existe aqui.
drop trigger if exists on_business_created_professional on public.businesses;
create trigger on_business_created_professional
  after insert on public.businesses
  for each row execute function public.handle_new_business_professional();

-- Limite de profissionais ativos pelo plano (1 / 3 / ilimitado).
-- Sem assinatura ativa vale o limite do Essencial (1).
create or replace function public.check_professional_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  p   text;
  lim int;
  n   int;
begin
  -- Triggers rodam antes do RLS: não revela o plano de empresa alheia.
  if auth.uid() is not null and not public.owns_business(new.business_id) then
    raise exception 'Sem permissão';
  end if;
  if not new.active then return new; end if;
  if tg_op = 'UPDATE' and old.active and old.business_id = new.business_id then return new; end if;

  p := public.business_plan(new.business_id);
  lim := case when p is null then 1 else public.plan_max_professionals(p) end;
  if lim is null then return new; end if;

  select count(*) into n from public.professionals
   where business_id = new.business_id and active and id <> new.id;
  if n >= lim then
    raise exception 'Seu plano permite até % profissional(is) ativo(s). Faça upgrade para adicionar mais.', lim;
  end if;
  return new;
end $$;

drop trigger if exists before_professional_write on public.professionals;
create trigger before_professional_write
  before insert or update on public.professionals
  for each row execute function public.check_professional_limit();

-- Profissionais que recebem agendamentos: os ativos; sem o recurso
-- "varios_profissionais" só o primeiro (o padrão).
create or replace function public.bookable_professionals(p_business uuid)
returns setof public.professionals
language sql stable security definer set search_path = public as $$
  select * from (
    select * from public.professionals
     where business_id = p_business and active
     order by sort, created_at
     limit case when public.business_has_feature(p_business, 'varios_profissionais') then null else 1 end
  ) x;
$$;

-- Versão pública (página de agendamento): só o necessário, sem expor o resto.
create or replace function public.list_booking_professionals(p_business uuid)
returns table (id uuid, business_id uuid, name text, active boolean, service_ids uuid[], sort int)
language sql stable security definer set search_path = public as $$
  select p.id, p.business_id, p.name, p.active, p.service_ids, p.sort
    from public.bookable_professionals(p_business) p
   where public.business_is_visible(p_business) or public.owns_business(p_business);
$$;
grant execute on function public.list_booking_professionals(uuid) to anon, authenticated;

-- Horários ocupados com o profissional de cada um (sem expor quem agendou).
create or replace function public.get_busy_slots_by_professional(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz, professional_id uuid)
language sql stable security definer set search_path = public as $$
  select a.starts_at, a.ends_at, a.professional_id
    from public.appointments a
   where a.business_id = p_business
     and a.status in ('pending', 'confirmed')
     and a.starts_at < p_to and a.ends_at > p_from
     and p_to - p_from <= interval '31 days'
   order by a.starts_at;
$$;
grant execute on function public.get_busy_slots_by_professional(uuid, timestamptz, timestamptz) to anon, authenticated;

-- ---------------------------------------------------------------------
-- A regra de não sobrepor horários passa a valer por profissional
-- ---------------------------------------------------------------------
alter table public.appointments drop constraint if exists appointments_no_overlap;
alter table public.appointments drop constraint if exists appointments_no_overlap_professional;
alter table public.appointments add constraint appointments_no_overlap_professional exclude using gist (
  professional_id with =,
  tstzrange(starts_at, ends_at, '[)') with &&
) where (status in ('pending', 'confirmed'));

-- ---------------------------------------------------------------------
-- Cadastro de clientes da empresa
-- ---------------------------------------------------------------------
create table if not exists public.clients (
  id           uuid primary key default gen_random_uuid(),
  business_id  uuid not null references public.businesses(id) on delete cascade,
  -- Vínculo opcional com a conta do cliente no app.
  profile_id   uuid references public.profiles(id) on delete set null,
  name         text not null default '',
  phone        text,
  notes        text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists clients_business_idx on public.clients (business_id, lower(name));
create unique index if not exists clients_business_profile_idx
  on public.clients (business_id, profile_id) where profile_id is not null;

alter table public.appointments
  add column if not exists client_record_id uuid references public.clients(id) on delete set null;
create index if not exists appointments_client_record_idx on public.appointments (client_record_id, starts_at);

-- Preenche o cadastro com quem já agendou (dados do agendamento mais recente).
insert into public.clients (business_id, profile_id, name, phone)
select distinct on (a.business_id, a.client_id) a.business_id, a.client_id, a.client_name, a.client_phone
  from public.appointments a
 where exists (select 1 from public.profiles pr where pr.id = a.client_id)
 order by a.business_id, a.client_id, a.created_at desc
on conflict do nothing;

update public.appointments a
   set client_record_id = c.id
  from public.clients c
 where a.client_record_id is null and c.business_id = a.business_id and c.profile_id = a.client_id;

-- ---------------------------------------------------------------------
-- Ao criar um agendamento: escolhe/valida o profissional e liga ao cliente.
-- Roda depois de before_appointment_insert (ordem alfabética), com
-- ends_at, client_name e client_phone já preenchidos.
-- ---------------------------------------------------------------------
create or replace function public.prepare_appointment_profissional()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  pid uuid;
  cid uuid;
begin
  if new.professional_id is not null then
    if not exists (
      select 1 from public.bookable_professionals(new.business_id) p
       where p.id = new.professional_id
         and (p.service_ids is null or cardinality(p.service_ids) = 0 or new.service_id = any (p.service_ids))
    ) then
      raise exception 'Profissional inválido para este serviço';
    end if;
  else
    -- "Qualquer um": o primeiro profissional livre que atende o serviço.
    select p.id into pid
      from public.bookable_professionals(new.business_id) p
     where (p.service_ids is null or cardinality(p.service_ids) = 0 or new.service_id = any (p.service_ids))
       and not exists (
         select 1 from public.appointments a
          where a.professional_id = p.id
            and a.status in ('pending', 'confirmed')
            and tstzrange(a.starts_at, a.ends_at, '[)') && tstzrange(new.starts_at, new.ends_at, '[)')
       )
     order by p.sort, p.created_at
     limit 1;
    if pid is null then
      raise exception 'Esse horário acabou de ser ocupado. Escolha outro.';
    end if;
    new.professional_id := pid;
  end if;

  -- Cadastro do cliente: cria na primeira vez; depois só completa o que estiver vazio
  -- (não sobrescreve o que o dono editou).
  insert into public.clients (business_id, profile_id, name, phone)
  values (new.business_id, new.client_id, new.client_name, new.client_phone)
  on conflict (business_id, profile_id) where profile_id is not null
  do update set
    name  = case when public.clients.name = '' then excluded.name else public.clients.name end,
    phone = coalesce(public.clients.phone, excluded.phone)
  returning id into cid;
  new.client_record_id := cid;

  return new;
end $$;

drop trigger if exists before_appointment_insert_profissional on public.appointments;
create trigger before_appointment_insert_profissional
  before insert on public.appointments
  for each row execute function public.prepare_appointment_profissional();

-- Profissional, cliente vinculado e presença:
--  * profissional e cadastro do cliente não mudam pelo app;
--  * marcar "faltou" (no_show) exige o recurso "presenca".
create or replace function public.guard_appointment_update_profissional()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if new.professional_id is distinct from old.professional_id
     or new.client_record_id is distinct from old.client_record_id then
    raise exception 'Só o status do agendamento pode ser alterado';
  end if;
  if new.status = 'no_show' and old.status <> 'no_show'
     and not public.business_has_feature(old.business_id, 'presenca') then
    raise exception 'Marcar falta está disponível a partir do plano Profissional';
  end if;
  return new;
end $$;

drop trigger if exists before_appointment_update_profissional on public.appointments;
create trigger before_appointment_update_profissional
  before update on public.appointments
  for each row execute function public.guard_appointment_update_profissional();

-- Histórico de atendimentos de um cliente (recurso "historico").
create or replace function public.client_history(p_client uuid)
returns setof public.appointments
language sql stable security definer set search_path = public as $$
  select a.*
    from public.appointments a
    join public.clients c on c.id = a.client_record_id
   where c.id = p_client
     and public.owns_business(c.business_id)
     and public.business_has_feature(c.business_id, 'historico')
   order by a.starts_at desc
   limit 500;
$$;
grant execute on function public.client_history(uuid) to authenticated;

create or replace function public.touch_client()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists before_client_update on public.clients;
create trigger before_client_update
  before update on public.clients
  for each row execute function public.touch_client();

-- ---------------------------------------------------------------------
-- Segurança (RLS)
-- ---------------------------------------------------------------------
alter table public.professionals enable row level security;
alter table public.clients       enable row level security;

-- Profissionais: o dono gerencia. O público usa list_booking_professionals().
drop policy if exists "profissional: dono lê" on public.professionals;
create policy "profissional: dono lê" on public.professionals
  for select using (public.owns_business(business_id));
drop policy if exists "profissional: dono cria" on public.professionals;
create policy "profissional: dono cria" on public.professionals
  for insert with check (public.owns_business(business_id));
drop policy if exists "profissional: dono edita" on public.professionals;
create policy "profissional: dono edita" on public.professionals
  for update using (public.owns_business(business_id)) with check (public.owns_business(business_id));
-- Sem DELETE: profissional com histórico só é desativado.

-- Clientes: só o dono da empresa, e só com o recurso "clientes" no plano.
drop policy if exists "cliente: dono lê" on public.clients;
create policy "cliente: dono lê" on public.clients
  for select using (public.owns_business(business_id) and public.business_has_feature(business_id, 'clientes'));
drop policy if exists "cliente: dono cria" on public.clients;
create policy "cliente: dono cria" on public.clients
  for insert with check (public.owns_business(business_id) and public.business_has_feature(business_id, 'clientes'));
drop policy if exists "cliente: dono edita" on public.clients;
create policy "cliente: dono edita" on public.clients
  for update using (public.owns_business(business_id) and public.business_has_feature(business_id, 'clientes'))
  with check (public.owns_business(business_id) and public.business_has_feature(business_id, 'clientes'));
drop policy if exists "cliente: dono apaga" on public.clients;
create policy "cliente: dono apaga" on public.clients
  for delete using (public.owns_business(business_id) and public.business_has_feature(business_id, 'clientes'));
