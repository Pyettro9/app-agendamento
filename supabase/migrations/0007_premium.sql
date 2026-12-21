-- =====================================================================
-- Plano Premium: relatórios, clientes sumidos, exportar e lembretes.
-- Os cálculos ficam no app (src/lib/reports.ts); aqui o servidor só entrega
-- o histórico com o preço do serviço, e apenas para o dono da empresa cujo
-- plano libera o recurso pedido (business_has_feature, de 0003_plans.sql).
-- =====================================================================

create or replace function public.premium_appointments(
  p_business uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_feature text
)
returns table (
  id uuid,
  business_id uuid,
  service_id uuid,
  client_id uuid,
  service_name text,
  client_name text,
  client_phone text,
  starts_at timestamptz,
  ends_at timestamptz,
  status text,
  notes text,
  price_cents int
)
language plpgsql stable security definer set search_path = public as $$
begin
  if p_feature not in ('lembrete_whatsapp', 'relatorios', 'clientes_sumidos', 'exportar') then
    raise exception 'Recurso inválido: %', p_feature;
  end if;
  if not public.owns_business(p_business) then
    raise exception 'Sem permissão';
  end if;
  if not public.business_has_feature(p_business, p_feature) then
    raise exception 'Recurso disponível no plano Premium';
  end if;
  -- Limite de segurança: no máximo 5 anos por consulta.
  if p_to - p_from > interval '1830 days' then
    raise exception 'Período muito longo';
  end if;

  return query
    select a.id, a.business_id, a.service_id, a.client_id, a.service_name, a.client_name,
           a.client_phone, a.starts_at, a.ends_at, a.status, a.notes, s.price_cents::int
      from public.appointments a
      left join public.services s on s.id = a.service_id
     where a.business_id = p_business
       and a.starts_at >= p_from
       and a.starts_at < p_to
     order by a.starts_at;
end;
$$;

revoke all on function public.premium_appointments(uuid, timestamptz, timestamptz, text) from public;
grant execute on function public.premium_appointments(uuid, timestamptz, timestamptz, text) to authenticated;
