-- =====================================================================
-- App de Agendamento — esquema do banco (Supabase / Postgres)
-- Rode este arquivo inteiro no SQL Editor do Supabase (ou `supabase db push`).
-- =====================================================================

create extension if not exists btree_gist;

-- ---------------------------------------------------------------------
-- Perfis (1 por usuário do Supabase Auth)
-- ---------------------------------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  phone       text,
  role        text not null default 'client' check (role in ('client', 'business')),
  created_at  timestamptz not null default now()
);

-- Cria o perfil automaticamente quando alguém se cadastra.
-- O app envia full_name/role/phone em options.data do signUp.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.raw_user_meta_data->>'phone',
    case when new.raw_user_meta_data->>'role' = 'business' then 'business' else 'client' end
  );
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- Categorias (árvore: categoria > subcategoria > especialidade)
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id         serial primary key,
  parent_id  int references public.categories(id) on delete cascade,
  name       text not null,
  slug       text not null unique,
  icon       text,
  sort       int not null default 0
);
create index if not exists categories_parent_idx on public.categories(parent_id);

-- ---------------------------------------------------------------------
-- Empresas
-- ---------------------------------------------------------------------
create table if not exists public.businesses (
  id                     uuid primary key default gen_random_uuid(),
  owner_id               uuid not null unique references public.profiles(id) on delete cascade,
  name                   text not null,
  description            text not null default '',
  category_id            int references public.categories(id) on delete set null,
  phone                  text,
  whatsapp               text,
  address                text not null default '',
  city                   text not null default '',
  state                  text not null default '',
  lat                    double precision,
  lng                    double precision,
  logo_url               text,
  -- true  = o cliente agenda e fica "aguardando confirmação"
  -- false = o agendamento já entra confirmado
  requires_confirmation  boolean not null default false,
  slot_interval_min      int not null default 30 check (slot_interval_min between 5 and 240),
  is_published           boolean not null default false,
  created_at             timestamptz not null default now()
);
create index if not exists businesses_city_idx on public.businesses (lower(city));
create index if not exists businesses_category_idx on public.businesses (category_id);

-- ---------------------------------------------------------------------
-- Serviços oferecidos
-- ---------------------------------------------------------------------
create table if not exists public.services (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses(id) on delete cascade,
  name          text not null,
  description   text not null default '',
  duration_min  int not null check (duration_min between 5 and 600),
  price_cents   int check (price_cents is null or price_cents >= 0),
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);
create index if not exists services_business_idx on public.services(business_id);

-- ---------------------------------------------------------------------
-- Horário de funcionamento (0 = domingo ... 6 = sábado)
-- ---------------------------------------------------------------------
create table if not exists public.business_hours (
  business_id  uuid not null references public.businesses(id) on delete cascade,
  weekday      smallint not null check (weekday between 0 and 6),
  closed       boolean not null default false,
  opens        time,
  closes       time,
  break_start  time,
  break_end    time,
  primary key (business_id, weekday),
  check (closed or (opens is not null and closes is not null and opens < closes)),
  check ((break_start is null) = (break_end is null)),
  check (break_start is null or break_start < break_end)
);

-- ---------------------------------------------------------------------
-- Assinatura da empresa (cobrança via Google Play)
-- ---------------------------------------------------------------------
create table if not exists public.subscriptions (
  business_id         uuid primary key references public.businesses(id) on delete cascade,
  status              text not null default 'trial'
                        check (status in ('trial', 'active', 'past_due', 'canceled', 'expired')),
  provider            text check (provider in ('google_play', 'manual')),
  product_id          text,
  purchase_token      text,
  current_period_end  timestamptz,
  updated_at          timestamptz not null default now()
);
create unique index if not exists subscriptions_purchase_token_idx
  on public.subscriptions (purchase_token) where purchase_token is not null;

-- Ativa = dentro do período pago/teste. No Google Play "canceled" significa
-- só "não renova": a empresa continua ativa até o fim do período já pago.
create or replace function public.business_is_active(b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.subscriptions s
    where s.business_id = b
      and s.status in ('trial', 'active', 'past_due', 'canceled')
      and (s.current_period_end > now() or (s.current_period_end is null and s.provider = 'manual'))
  );
$$;

-- Registro de quem já usou o teste grátis (impede apagar e recriar para ganhar outro).
create table if not exists public.trial_claims (
  owner_id   uuid primary key,
  claimed_at timestamptz not null default now()
);
alter table public.trial_claims enable row level security; -- sem políticas: ninguém lê pelo app

-- Toda empresa nova ganha 30 dias de teste grátis (uma vez por conta).
create or replace function public.handle_new_business()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.trial_claims where owner_id = new.owner_id) then
    insert into public.subscriptions (business_id, status, provider, current_period_end)
    values (new.id, 'expired', null, now())
    on conflict (business_id) do nothing;
  else
    insert into public.trial_claims (owner_id) values (new.owner_id);
    insert into public.subscriptions (business_id, status, provider, current_period_end)
    values (new.id, 'trial', null, now() + interval '30 days')
    on conflict (business_id) do nothing;
  end if;
  return new;
end $$;

drop trigger if exists on_business_created on public.businesses;
create trigger on_business_created
  after insert on public.businesses
  for each row execute function public.handle_new_business();

-- Só perfis do tipo "empresa" podem criar empresa, e só uma.
create or replace function public.check_business_owner()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.profiles where id = new.owner_id and role = 'business') then
    raise exception 'Apenas contas de empresa podem cadastrar uma empresa';
  end if;
  return new;
end $$;

drop trigger if exists before_business_insert on public.businesses;
create trigger before_business_insert
  before insert on public.businesses
  for each row execute function public.check_business_owner();

-- ---------------------------------------------------------------------
-- Agendamentos
-- ---------------------------------------------------------------------
create table if not exists public.appointments (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses(id) on delete cascade,
  service_id    uuid references public.services(id) on delete set null,
  client_id     uuid not null references public.profiles(id) on delete cascade,
  service_name  text not null default '',
  client_name   text not null default '',
  client_phone  text,
  starts_at     timestamptz not null,
  ends_at       timestamptz not null,
  status        text not null default 'pending'
                  check (status in ('pending', 'confirmed', 'cancelled', 'completed', 'no_show')),
  notes         text not null default '',
  created_at    timestamptz not null default now(),
  check (ends_at > starts_at),
  -- Impede dois agendamentos ativos no mesmo horário da mesma empresa.
  constraint appointments_no_overlap exclude using gist (
    business_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('pending', 'confirmed'))
);
create index if not exists appointments_business_time_idx on public.appointments (business_id, starts_at);
create index if not exists appointments_client_idx on public.appointments (client_id, starts_at);

-- Ao criar: preenche duração/nome do serviço, dados do cliente e o status
-- conforme a escolha da empresa (confirmação manual ou automática).
create or replace function public.prepare_appointment()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  svc  public.services%rowtype;
  biz  public.businesses%rowtype;
  prof public.profiles%rowtype;
  local_start timestamp;
  local_end   timestamp;
  h public.business_hours%rowtype;
begin
  select * into biz from public.businesses where id = new.business_id;
  if not found then raise exception 'Empresa não encontrada'; end if;
  if not public.business_is_active(biz.id) or not biz.is_published then
    raise exception 'Esta empresa não está aceitando agendamentos no momento';
  end if;

  select * into svc from public.services
   where id = new.service_id and business_id = new.business_id and active;
  if not found then raise exception 'Serviço inválido'; end if;

  if new.starts_at < now() then raise exception 'Não é possível agendar no passado'; end if;

  select * into prof from public.profiles where id = new.client_id;

  new.ends_at      := new.starts_at + make_interval(mins => svc.duration_min);
  new.service_name := svc.name;
  new.client_name  := coalesce(nullif(prof.full_name, ''), 'Cliente');
  new.client_phone := prof.phone;
  new.status       := case when biz.requires_confirmation then 'pending' else 'confirmed' end;

  -- Confere se cabe no horário de funcionamento (fuso de Brasília).
  local_start := new.starts_at at time zone 'America/Sao_Paulo';
  local_end   := new.ends_at   at time zone 'America/Sao_Paulo';
  select * into h from public.business_hours
   where business_id = biz.id and weekday = extract(dow from local_start);
  if not found or h.closed
     or local_start::date <> local_end::date
     or local_start::time < h.opens or local_end::time > h.closes
     or (h.break_start is not null and local_start::time < h.break_end and local_end::time > h.break_start)
  then
    raise exception 'Horário fora do expediente da empresa';
  end if;

  -- Só nos horários da grade da empresa (ex.: de 30 em 30 min a partir da abertura).
  if (extract(epoch from (local_start::time - h.opens))::int / 60) % biz.slot_interval_min <> 0 then
    raise exception 'Horário inválido';
  end if;

  return new;
end $$;

drop trigger if exists before_appointment_insert on public.appointments;
create trigger before_appointment_insert
  before insert on public.appointments
  for each row execute function public.prepare_appointment();

-- Regras de mudança de status:
--  * cliente só pode cancelar o próprio agendamento;
--  * empresa pode confirmar, cancelar, concluir ou marcar falta.
create or replace function public.guard_appointment_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  is_owner boolean;
begin
  -- Servidor / painel administrativo (service_role) pode tudo.
  if auth.uid() is null then return new; end if;

  select exists (select 1 from public.businesses b where b.id = old.business_id and b.owner_id = auth.uid())
    into is_owner;

  if new.business_id <> old.business_id or new.client_id <> old.client_id
     or new.starts_at <> old.starts_at or new.ends_at <> old.ends_at
     or new.service_id is distinct from old.service_id then
    raise exception 'Só o status do agendamento pode ser alterado';
  end if;
  if new.service_name <> old.service_name or new.client_name <> old.client_name
     or new.client_phone is distinct from old.client_phone or new.created_at <> old.created_at then
    raise exception 'Só o status do agendamento pode ser alterado';
  end if;

  if new.status <> old.status then
    if old.status not in ('pending', 'confirmed') then
      raise exception 'Este agendamento já foi finalizado';
    end if;
    if not is_owner and old.starts_at < now() then
      raise exception 'Não é possível cancelar um agendamento que já passou';
    end if;
  end if;

  if not is_owner then
    if auth.uid() <> old.client_id then raise exception 'Sem permissão'; end if;
    if new.status <> old.status and new.status <> 'cancelled' then
      raise exception 'O cliente só pode cancelar o agendamento';
    end if;
    if new.notes <> old.notes then raise exception 'Sem permissão'; end if;
  end if;
  return new;
end $$;

drop trigger if exists before_appointment_update on public.appointments;
create trigger before_appointment_update
  before update on public.appointments
  for each row execute function public.guard_appointment_update();

-- Horários ocupados de um dia (sem expor quem agendou).
create or replace function public.get_busy_slots(p_business uuid, p_from timestamptz, p_to timestamptz)
returns table (starts_at timestamptz, ends_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.starts_at, a.ends_at
    from public.appointments a
   where a.business_id = p_business
     and a.status in ('pending', 'confirmed')
     and a.starts_at < p_to and a.ends_at > p_from
     and p_to - p_from <= interval '31 days'
   order by a.starts_at;
$$;

-- O cliente tem (ou teve) agendamento nesta empresa? Usado para ele continuar
-- vendo o nome da empresa no histórico mesmo que ela saia do ar.
-- security definer evita recursão entre as políticas de businesses e appointments.
create or replace function public.client_has_appointment(b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.appointments a where a.business_id = b and a.client_id = auth.uid());
$$;

create or replace function public.owns_business(b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.businesses x where x.id = b and x.owner_id = auth.uid());
$$;

create or replace function public.business_is_visible(b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.businesses x where x.id = b and x.is_published)
         and public.business_is_active(b);
$$;
grant execute on function public.get_busy_slots(uuid, timestamptz, timestamptz) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Segurança (Row Level Security)
-- ---------------------------------------------------------------------
alter table public.profiles       enable row level security;
alter table public.categories     enable row level security;
alter table public.businesses     enable row level security;
alter table public.services       enable row level security;
alter table public.business_hours enable row level security;
alter table public.subscriptions  enable row level security;
alter table public.appointments   enable row level security;

-- profiles
drop policy if exists "perfil: ler o próprio" on public.profiles;
create policy "perfil: ler o próprio" on public.profiles
  for select using (id = auth.uid());
drop policy if exists "perfil: editar o próprio" on public.profiles;
create policy "perfil: editar o próprio" on public.profiles
  for update using (id = auth.uid()) with check (id = auth.uid());

-- O tipo de conta (cliente/empresa) não pode ser trocado pelo app.
create or replace function public.guard_profile_role()
returns trigger language plpgsql as $$
begin
  if new.role <> old.role and auth.role() <> 'service_role' then
    raise exception 'O tipo de conta não pode ser alterado';
  end if;
  return new;
end $$;
drop trigger if exists before_profile_update on public.profiles;
create trigger before_profile_update
  before update on public.profiles
  for each row execute function public.guard_profile_role();

-- categories: leitura pública
drop policy if exists "categorias: leitura pública" on public.categories;
create policy "categorias: leitura pública" on public.categories for select using (true);

-- businesses
drop policy if exists "empresa: pública se publicada e ativa" on public.businesses;
create policy "empresa: pública se publicada e ativa" on public.businesses
  for select using (
    (is_published and public.business_is_active(id))
    or owner_id = auth.uid()
    or public.client_has_appointment(id)
  );
drop policy if exists "empresa: dono cria" on public.businesses;
create policy "empresa: dono cria" on public.businesses
  for insert with check (owner_id = auth.uid());
drop policy if exists "empresa: dono edita" on public.businesses;
create policy "empresa: dono edita" on public.businesses
  for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
-- Sem política de DELETE: a empresa não é apagada pelo app (para "sair do ar"
-- basta despublicar). Exclusão de conta é feita pelo suporte (service_role).
drop policy if exists "empresa: dono apaga" on public.businesses;

-- services
drop policy if exists "serviço: leitura pública" on public.services;
create policy "serviço: leitura pública" on public.services
  for select using (public.business_is_visible(business_id) or public.owns_business(business_id));
drop policy if exists "serviço: dono gerencia" on public.services;
create policy "serviço: dono gerencia" on public.services
  for all using (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()))
  with check (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()));

-- business_hours
drop policy if exists "horário: leitura pública" on public.business_hours;
create policy "horário: leitura pública" on public.business_hours
  for select using (public.business_is_visible(business_id) or public.owns_business(business_id));
drop policy if exists "horário: dono gerencia" on public.business_hours;
create policy "horário: dono gerencia" on public.business_hours
  for all using (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()))
  with check (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()));

-- subscriptions: o dono só lê; quem grava é a função do servidor (service_role)
drop policy if exists "assinatura: dono lê" on public.subscriptions;
create policy "assinatura: dono lê" on public.subscriptions
  for select using (exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid()));

-- appointments
drop policy if exists "agendamento: cliente e empresa leem" on public.appointments;
create policy "agendamento: cliente e empresa leem" on public.appointments
  for select using (
    client_id = auth.uid()
    or exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid())
  );
drop policy if exists "agendamento: cliente cria" on public.appointments;
create policy "agendamento: cliente cria" on public.appointments
  for insert with check (
    client_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'client')
  );
drop policy if exists "agendamento: cliente e empresa atualizam" on public.appointments;
create policy "agendamento: cliente e empresa atualizam" on public.appointments
  for update using (
    client_id = auth.uid()
    or exists (select 1 from public.businesses b where b.id = business_id and b.owner_id = auth.uid())
  );

-- ---------------------------------------------------------------------
-- Armazenamento das logos (bucket público "logos")
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('logos', 'logos', true)
on conflict (id) do nothing;

-- Bucket público: as imagens abrem pela URL sem política de leitura
-- (assim ninguém consegue listar todos os arquivos).
drop policy if exists "logos: leitura pública" on storage.objects;
drop policy if exists "logos: dono envia" on storage.objects;
create policy "logos: dono envia" on storage.objects
  for insert to authenticated with check (
    bucket_id = 'logos' and (storage.foldername(name))[1] = auth.uid()::text
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'business')
  );
drop policy if exists "logos: dono apaga" on storage.objects;
create policy "logos: dono apaga" on storage.objects
  for delete to authenticated using (bucket_id = 'logos' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "logos: dono troca" on storage.objects;
create policy "logos: dono troca" on storage.objects
  for update to authenticated using (bucket_id = 'logos' and (storage.foldername(name))[1] = auth.uid()::text);
