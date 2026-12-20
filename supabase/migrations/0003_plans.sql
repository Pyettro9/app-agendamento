-- =====================================================================
-- Planos: Essencial, Profissional e Premium
-- Mesmas regras de src/lib/plans.ts — mantenha os dois arquivos iguais.
-- =====================================================================

alter table public.subscriptions
  add column if not exists plan text not null default 'premium'
    check (plan in ('essencial', 'profissional', 'premium'));

-- Período: mensal ou anual (anual = 2 meses grátis).
alter table public.subscriptions
  add column if not exists billing_period text not null default 'monthly'
    check (billing_period in ('monthly', 'yearly'));

-- Plano em vigor da empresa. Teste grátis libera tudo (premium).
-- Sem assinatura ativa: null (nada liberado).
create or replace function public.business_plan(b uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
           when not public.business_is_active(b) then null
           when s.status = 'trial' then 'premium'
           else s.plan
         end
    from public.subscriptions s
   where s.business_id = b;
$$;

create or replace function public.plan_has_feature(p text, f text)
returns boolean language sql immutable as $$
  select case p
    when 'essencial' then f in ('pagina_agendamento', 'whatsapp_mensagem', 'bloqueios')
    when 'profissional' then f in ('pagina_agendamento', 'whatsapp_mensagem', 'bloqueios',
      'varios_profissionais', 'clientes', 'historico', 'painel_do_dia', 'presenca')
    when 'premium' then true
    else false
  end;
$$;

create or replace function public.business_has_feature(b uuid, f text)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.plan_has_feature(public.business_plan(b), f), false);
$$;

-- Limites numéricos (null = ilimitado).
create or replace function public.plan_max_professionals(p text)
returns int language sql immutable as $$
  select case p when 'essencial' then 1 when 'profissional' then 3 else null end;
$$;

create or replace function public.plan_max_appointments_month(p text)
returns int language sql immutable as $$
  select case p when 'essencial' then 100 else null end;
$$;

grant execute on function public.business_plan(uuid) to authenticated;
grant execute on function public.business_has_feature(uuid, text) to authenticated;
