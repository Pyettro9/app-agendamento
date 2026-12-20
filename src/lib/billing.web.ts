// No navegador não existe Google Play Billing: a empresa assina pelo app Android.
export const SUBSCRIPTION_ID = process.env.EXPO_PUBLIC_PLAY_SUBSCRIPTION_ID || 'assinatura_mensal';
export const billingSupported = false;
export type PlanInfo = { id: string; title: string; price: string; offerToken: string | null };
export async function loadPlan(): Promise<PlanInfo | null> {
  return null;
}
export function subscribe(): Promise<void> {
  return Promise.reject(new Error('Assine pelo app Android.'));
}
export async function closeBilling() {}
