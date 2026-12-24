import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';

/**
 * Real payments through RevenueCat (Apple in-app purchases).
 * Switched OFF automatically in Expo Go and until a RevenueCat iOS key is set in app.json
 * (expo.extra.revenuecatIosKey). While off, the app keeps the test-mode paywall.
 *
 * RevenueCat setup this expects:
 *  - Entitlement id "pro"
 *  - Current offering with an Annual package (with a 3-day free trial set in App Store Connect)
 *    and a Monthly package.
 */
const KEY: string = ((Constants.expoConfig?.extra as Record<string, unknown> | undefined)?.revenuecatIosKey as string) || '';
export const PAYMENTS_LIVE = Platform.OS === 'ios' && !!KEY && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;
export const ENTITLEMENT = 'pro';

let P: any = null; // react-native-purchases, loaded only in a real build
let ready: Promise<void> | null = null;

export function initPayments() {
  if (!PAYMENTS_LIVE) return Promise.resolve();
  if (!ready) {
    ready = (async () => {
      P = require('react-native-purchases').default;
      P.configure({ apiKey: KEY });
    })().catch(() => { P = null; });
  }
  return ready;
}

// RevenueCat entitlement id: the dashboard uses "trade_reps_pro"; "pro" kept for older setups.
const active = (info: any) => !!(info?.entitlements?.active?.[ENTITLEMENT] || info?.entitlements?.active?.trade_reps_pro);

export async function isProActive(): Promise<boolean | null> {
  await initPayments();
  if (!P) return null;
  try { return active(await P.getCustomerInfo()); } catch { return null; }
}

export type Prices = { yearly: string; monthly: string; yearlyPerMonth?: string };
export async function getPrices(): Promise<Prices | null> {
  await initPayments();
  if (!P) return null;
  try {
    const cur = (await P.getOfferings()).current;
    if (!cur?.annual || !cur?.monthly) return null;
    const y = cur.annual.product, m = cur.monthly.product;
    return { yearly: y.priceString, monthly: m.priceString, yearlyPerMonth: y.pricePerMonthString || undefined };
  } catch { return null; }
}

/** Buy a plan. The 3-day trial comes from the App Store intro offer on the yearly plan. */
export async function buy(plan: 'yearly' | 'monthly'): Promise<'ok' | 'cancelled' | 'error'> {
  await initPayments();
  if (!P) return 'error';
  try {
    const cur = (await P.getOfferings()).current;
    const pkg = plan === 'yearly' ? cur?.annual : cur?.monthly;
    if (!pkg) return 'error';
    const { customerInfo } = await P.purchasePackage(pkg);
    return active(customerInfo) ? 'ok' : 'error';
  } catch (e: any) {
    return e?.userCancelled ? 'cancelled' : 'error';
  }
}

export async function restore(): Promise<boolean> {
  await initPayments();
  if (!P) return false;
  try { return active(await P.restorePurchases()); } catch { return false; }
}
