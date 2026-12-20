// Assinatura da empresa pelo Google Play Billing (Android).
// Fluxo: busca o produto -> abre a compra -> o servidor valida o token no Google
// -> só então "finaliza" a transação (o Google estorna se não finalizar em 3 dias).
import { Platform } from 'react-native';
import {
  endConnection,
  fetchProducts,
  finishTransaction,
  initConnection,
  purchaseErrorListener,
  purchaseUpdatedListener,
  requestPurchase,
  type Purchase,
} from 'expo-iap';

export const SUBSCRIPTION_ID = process.env.EXPO_PUBLIC_PLAY_SUBSCRIPTION_ID || 'assinatura_mensal';

export const billingSupported = Platform.OS === 'android';

export type PlanInfo = { id: string; title: string; price: string; offerToken: string | null };

let connected = false;
async function connect() {
  if (!connected) {
    await initConnection();
    connected = true;
  }
}

export async function loadPlan(): Promise<PlanInfo | null> {
  if (!billingSupported) return null;
  await connect();
  const products = (await fetchProducts({ skus: [SUBSCRIPTION_ID], type: 'subs' })) ?? [];
  const p = products[0] as any;
  if (!p) return null;
  const offer = p.subscriptionOffers?.[0];
  return {
    id: p.id,
    title: p.title ?? p.displayName ?? 'Assinatura mensal',
    price: offer?.displayPrice ?? p.displayPrice ?? '',
    offerToken: offer?.offerTokenAndroid ?? null,
  };
}

/**
 * Abre a tela de pagamento do Google Play e espera o resultado.
 * `verify` envia o token para o servidor; se ele aprovar, finalizamos a compra.
 */
export function subscribe(plan: PlanInfo, verify: (purchase: { productId: string; purchaseToken: string }) => Promise<void>): Promise<void> {
  return new Promise(async (resolve, reject) => {
    let done = false;
    const cleanup = () => {
      okSub.remove();
      errSub.remove();
    };
    const okSub = purchaseUpdatedListener(async (purchase: Purchase) => {
      if (done || purchase.productId !== plan.id) return;
      done = true;
      try {
        const token = (purchase as any).purchaseToken ?? (purchase as any).purchaseTokenAndroid;
        if (!token) throw new Error('Compra sem token');
        await verify({ productId: purchase.productId, purchaseToken: token });
        await finishTransaction({ purchase, isConsumable: false });
        resolve();
      } catch (e) {
        reject(e);
      } finally {
        cleanup();
      }
    });
    const errSub = purchaseErrorListener((err: any) => {
      if (done) return;
      done = true;
      cleanup();
      reject(new Error(err?.code === 'user-cancelled' || err?.code === 'E_USER_CANCELLED' ? 'Compra cancelada.' : err?.message ?? 'Erro no pagamento.'));
    });
    try {
      await connect();
      await requestPurchase({
        type: 'subs',
        request: {
          google: {
            skus: [plan.id],
            subscriptionOffers: plan.offerToken ? [{ sku: plan.id, offerToken: plan.offerToken }] : undefined,
          },
        },
      } as any);
    } catch (e) {
      if (!done) {
        done = true;
        cleanup();
        reject(e);
      }
    }
  });
}

export async function closeBilling() {
  if (connected) {
    connected = false;
    await endConnection().catch(() => {});
  }
}
