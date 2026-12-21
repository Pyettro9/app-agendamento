// No navegador não existe Google Play Billing: a empresa assina pelo app Android.
// Mesma interface de billing.ts, para a tela de planos funcionar nos dois.
import type { PlanId } from './plans';

export type BillingPeriod = 'monthly' | 'yearly';
export const BASE_PLAN_IDS: Record<BillingPeriod, string> = { monthly: 'mensal', yearly: 'anual' };
export function periodFromBasePlanId(basePlanId: string | null | undefined): BillingPeriod {
  return basePlanId === BASE_PLAN_IDS.yearly ? 'yearly' : 'monthly';
}

export const billingSupported = false;

export type PlayOffer = {
  plan: PlanId;
  period: BillingPeriod;
  productId: string;
  basePlanId: string;
  price: string;
  offerToken: string | null;
};
export type PlayCatalog = Partial<Record<PlanId, Partial<Record<BillingPeriod, PlayOffer>>>>;
export type CurrentPlaySubscription = {
  plan: PlanId | null;
  period: BillingPeriod;
  productId: string;
  purchaseToken: string;
};
export type VerifyFn = (purchase: { productId: string; purchaseToken: string }) => Promise<void>;

export async function loadPlans(): Promise<PlayCatalog> {
  return {};
}
export async function getCurrentPlaySubscription(): Promise<CurrentPlaySubscription | null> {
  return null;
}
export function subscribe(_plan: PlanId, _period: BillingPeriod, _verify: VerifyFn): Promise<void> {
  return Promise.reject(new Error('Assine pelo app Android.'));
}
export async function closeBilling() {}
