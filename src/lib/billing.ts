// Assinatura da empresa pelo Google Play Billing (Android), via expo-iap 6.x.
//
// No Play Console existem 3 produtos de assinatura (PLAY_PRODUCT_IDS), cada um
// com dois planos base: "mensal" e "anual".
//
// Fluxo: carrega os produtos -> abre a compra -> o servidor valida o token no
// Google e grava plano/período -> só então "finaliza" a transação (o Google
// estorna se não finalizar em 3 dias).
//
// Troca de plano (upgrade/downgrade ou mensal <-> anual): usamos a substituição
// de assinatura do Play Billing 8.1+ (`subscriptionProductReplacementParams`),
// enviando o token da assinatura atual. O modo "with-time-proration" troca na
// hora e converte o valor que sobrou do plano antigo em dias no plano novo;
// funciona tanto para subir quanto para descer de plano.
import { Platform } from 'react-native';
import {
  endConnection,
  fetchProducts,
  finishTransaction,
  getActiveSubscriptions,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  type ActiveSubscription,
  type ProductSubscriptionAndroid,
  type Purchase,
  type SubscriptionOffer,
} from 'expo-iap';
import { PLAN_ORDER, PLAY_PRODUCT_IDS, planFromProductId, type PlanId } from './plans';

export type BillingPeriod = 'monthly' | 'yearly';

/** IDs dos planos base no Play Console (iguais nos 3 produtos). */
export const BASE_PLAN_IDS: Record<BillingPeriod, string> = { monthly: 'mensal', yearly: 'anual' };

export function periodFromBasePlanId(basePlanId: string | null | undefined): BillingPeriod {
  return basePlanId === BASE_PLAN_IDS.yearly ? 'yearly' : 'monthly';
}

export const billingSupported = Platform.OS === 'android';

/** Uma opção de compra: um plano num período (= um plano base no Play). */
export type PlayOffer = {
  plan: PlanId;
  period: BillingPeriod;
  productId: string;
  basePlanId: string;
  /** Preço formatado pelo Google (ex.: "R$ 65,00"). */
  price: string;
  offerToken: string | null;
};

export type PlayCatalog = Partial<Record<PlanId, Partial<Record<BillingPeriod, PlayOffer>>>>;

/** Assinatura do Google Play ativa neste aparelho/conta Google. */
export type CurrentPlaySubscription = {
  plan: PlanId | null;
  period: BillingPeriod;
  productId: string;
  purchaseToken: string;
};

let connected = false;
async function connect() {
  if (!connected) {
    await initConnection();
    connected = true;
  }
}

let catalog: PlayCatalog = {};

/** Escolhe a oferta do plano base (sem promoção) ou, se não houver, a primeira dele. */
function pickOffer(offers: SubscriptionOffer[], basePlanId: string): SubscriptionOffer | undefined {
  const ofBase = offers.filter((o) => o.basePlanIdAndroid === basePlanId);
  return ofBase.find((o) => !o.id || o.id === basePlanId) ?? ofBase[0];
}

function lastPhasePrice(o: SubscriptionOffer): string | null {
  const phases = o.pricingPhasesAndroid?.pricingPhaseList ?? [];
  return phases.length ? phases[phases.length - 1].formattedPrice : null;
}

/** Carrega os 3 produtos com os planos base mensal e anual. */
export async function loadPlans(): Promise<PlayCatalog> {
  if (!billingSupported) return {};
  await connect();
  const skus = PLAN_ORDER.map((p) => PLAY_PRODUCT_IDS[p]);
  const products = ((await fetchProducts({ skus, type: 'subs' })) ?? []) as ProductSubscriptionAndroid[];
  const next: PlayCatalog = {};
  for (const product of products) {
    const plan = planFromProductId(product.id);
    if (!plan || PLAY_PRODUCT_IDS[plan] !== product.id) continue;
    for (const period of ['monthly', 'yearly'] as BillingPeriod[]) {
      const basePlanId = BASE_PLAN_IDS[period];
      const offer = pickOffer(product.subscriptionOffers ?? [], basePlanId);
      if (!offer) continue;
      (next[plan] ??= {})[period] = {
        plan,
        period,
        productId: product.id,
        basePlanId,
        price: lastPhasePrice(offer) ?? offer.displayPrice,
        offerToken: offer.offerTokenAndroid ?? null,
      };
    }
  }
  catalog = next;
  return next;
}

const KNOWN_PRODUCTS = [...PLAN_ORDER.map((p) => PLAY_PRODUCT_IDS[p]), 'assinatura_mensal'];

/** Assinatura ativa na conta Google do aparelho (necessária para trocar de plano). */
export async function getCurrentPlaySubscription(): Promise<CurrentPlaySubscription | null> {
  if (!billingSupported) return null;
  await connect();
  const subs: ActiveSubscription[] = (await getActiveSubscriptions(KNOWN_PRODUCTS)) ?? [];
  const s = subs.find((x) => x.isActive && (x.purchaseTokenAndroid || x.purchaseToken));
  if (!s) return null;
  return {
    plan: planFromProductId(s.productId),
    period: periodFromBasePlanId(s.basePlanIdAndroid ?? s.currentPlanId),
    productId: s.productId,
    purchaseToken: (s.purchaseTokenAndroid ?? s.purchaseToken)!,
  };
}

export type VerifyFn = (purchase: { productId: string; purchaseToken: string }) => Promise<void>;

/**
 * Assina `plan` no `period` escolhido. Se já existir uma assinatura do app na
 * conta Google, faz a troca (substituição) em vez de criar uma segunda.
 * `verify` envia o token para o servidor; se ele aprovar, finalizamos a compra.
 */
export async function subscribe(plan: PlanId, period: BillingPeriod, verify: VerifyFn): Promise<void> {
  if (!billingSupported) throw new Error('Assine pelo app Android.');
  await connect();
  if (!catalog[plan]?.[period]) await loadPlans();
  const offer = catalog[plan]?.[period];
  if (!offer) throw new Error('Este plano ainda não está disponível no Google Play.');

  const current = await getCurrentPlaySubscription().catch(() => null);
  if (current && current.productId === offer.productId && current.period === period) {
    throw new Error('Você já assina este plano.');
  }

  return new Promise<void>((resolve, reject) => {
    let done = false;
    const finish = (err?: unknown) => {
      if (done) return;
      done = true;
      okSub.remove();
      errSub.remove();
      if (err) reject(err);
      else resolve();
    };

    const okSub = purchaseUpdatedListener(async (purchase: Purchase) => {
      if (done || purchase.productId !== offer.productId) return;
      try {
        const token = purchase.purchaseToken ?? (purchase as { purchaseTokenAndroid?: string | null }).purchaseTokenAndroid;
        if (!token) throw new Error('Compra sem token.');
        await verify({ productId: purchase.productId, purchaseToken: token });
        await finishTransaction({ purchase, isConsumable: false });
        finish();
      } catch (e) {
        finish(e);
      }
    });

    const errSub = purchaseErrorListener((err: { code?: string; message?: string }) => {
      const cancelled = err?.code === 'user-cancelled' || err?.code === 'E_USER_CANCELLED';
      finish(new Error(cancelled ? 'Compra cancelada.' : err?.message ?? 'Erro no pagamento.'));
    });

    requestPurchase({
      type: 'subs',
      request: {
        google: {
          skus: [offer.productId],
          subscriptionOffers: offer.offerToken ? [{ sku: offer.productId, offerToken: offer.offerToken }] : undefined,
          ...(current
            ? {
                purchaseToken: current.purchaseToken,
                subscriptionProductReplacementParams: {
                  oldProductId: current.productId,
                  replacementMode: 'with-time-proration',
                },
              }
            : {}),
        },
      },
    }).catch((e: unknown) => finish(e));
  });
}

export async function closeBilling() {
  if (connected) {
    connected = false;
    await endConnection().catch(() => {});
  }
}
