import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../api';
import { planHas, TRIAL_PLAN, type Feature, type PlanId } from '../lib/plans';
import type { Business, Subscription } from '../lib/types';

type BizState = {
  loading: boolean;
  business: Business | null;
  subscription: Subscription | null;
  /** Plano em vigor (null = sem assinatura ativa). */
  plan: PlanId | null;
  /** O plano atual libera este recurso? */
  can: (feature: Feature) => boolean;
  reload: () => Promise<void>;
};

const Ctx = createContext<BizState | null>(null);

export function BusinessProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [business, setBusiness] = useState<Business | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);

  const reload = useCallback(async () => {
    try {
      const b = await api.getMyBusiness();
      setBusiness(b);
      setSubscription(b ? await api.getSubscription(b.id) : null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const plan = currentPlan(subscription);
  const can = useCallback((f: Feature) => planHas(plan, f), [plan]);

  return <Ctx.Provider value={{ loading, business, subscription, plan, can, reload }}>{children}</Ctx.Provider>;
}

export function useMyBusiness(): BizState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useMyBusiness fora do BusinessProvider');
  return v;
}

export function subscriptionInfo(s: Subscription | null): { active: boolean; label: string; daysLeft: number | null } {
  if (!s) return { active: false, label: 'Sem assinatura', daysLeft: null };
  const end = s.current_period_end ? new Date(s.current_period_end) : null;
  const daysLeft = end ? Math.max(0, Math.ceil((end.getTime() - Date.now()) / 86400000)) : null;
  const inPeriod = end ? end.getTime() > Date.now() : s.provider === 'manual';
  const active = inPeriod && ['trial', 'active', 'past_due', 'canceled'].includes(s.status);
  const label = !active
    ? 'Assinatura vencida'
    : s.status === 'trial'
      ? `Teste grátis — ${daysLeft} dia(s) restantes`
      : s.status === 'canceled'
        ? `Cancelada — ativa até ${end?.toLocaleDateString('pt-BR')}`
        : s.status === 'past_due'
          ? 'Pagamento pendente no Google Play'
          : `Ativa até ${end?.toLocaleDateString('pt-BR')}`;
  return { active, label, daysLeft };
}

/** Plano em vigor: teste grátis libera tudo; vencida não libera nada. */
export function currentPlan(s: Subscription | null): PlanId | null {
  if (!s || !subscriptionInfo(s).active) return null;
  if (s.status === 'trial') return TRIAL_PLAN;
  return s.plan ?? 'profissional';
}
