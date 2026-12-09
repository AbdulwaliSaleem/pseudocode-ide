/**
 * PseudoIDE Pro subscriptions through Google Play Billing, using RevenueCat (react-native-purchases).
 *
 * - Products (Play Console): pseudoide_pro_monthly and pseudoide_pro_yearly, in a RevenueCat offering whose packages
 *   give the entitlement "pro". Prices are NEVER hard-coded: the screen shows each product's priceString, which Google
 *   Play gives in the user's own currency (e.g. PKR in Pakistan).
 * - The RevenueCat app user id is the Supabase user id, so RevenueCat's webhook (api/billing-webhook.js) can give that
 *   account Pro on the server. Pro then works on the website too.
 * - API key: EXPO_PUBLIC_REVENUECAT_ANDROID_KEY (a public SDK key, "goog_…"; safe in the app). Without it, or in
 *   Expo Go / on the web, purchases are unavailable and the Pro screen says so.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { refreshPlan } from './plan';

export const PRODUCTS = ['pseudoide_pro_monthly', 'pseudoide_pro_yearly'];
export const ENTITLEMENT = 'pro';
export type ProPackage = { id: string; productId: string; title: string; price: string; period: 'month' | 'year' | 'other'; raw: unknown };

let lib: any = undefined;
function rc(): any {
  if (lib !== undefined) return lib;
  lib = null;
  if (Platform.OS !== 'android' || Constants.executionEnvironment === 'storeClient' || !process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY) return lib;
  // Loaded lazily: the native module is missing in Expo Go and on the web.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  try { lib = require('react-native-purchases').default; } catch { lib = null; }
  return lib;
}
export const purchasesSupported = () => !!rc();

let configuredFor: string | null = null;
/** Sets up RevenueCat for this signed-in user (Supabase id). Safe to call again. */
export async function setupPurchases(userId: string): Promise<boolean> {
  const P = rc();
  if (!P) return false;
  try {
    if (configuredFor === null) P.configure({ apiKey: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY, appUserID: userId });
    else if (configuredFor !== userId) await P.logIn(userId);
    configuredFor = userId;
    return true;
  } catch { return false; }
}

/** The Pro packages with Google Play's localized prices, monthly and yearly. */
export async function proPackages(): Promise<ProPackage[]> {
  const P = rc();
  if (!P || !configuredFor) return [];
  const o = await P.getOfferings();
  const pkgs: any[] = o?.current?.availablePackages ?? [];
  return pkgs
    .filter((p) => PRODUCTS.some((id) => String(p.product?.identifier ?? '').startsWith(id)))
    .map((p) => ({
      id: p.identifier, productId: p.product.identifier, title: p.product.title, price: p.product.priceString,
      period: String(p.product.identifier).includes('year') ? 'year' : String(p.product.identifier).includes('month') ? 'month' : 'other',
      raw: p,
    }));
}

const hasPro = (info: any) => !!info?.entitlements?.active?.[ENTITLEMENT];

/** Buys a package. 'done', 'cancelled' or an error message. The server switches Pro on from the webhook. */
export async function buy(p: ProPackage): Promise<'done' | 'cancelled' | string> {
  const P = rc();
  if (!P) return 'unavailable';
  try {
    const r = await P.purchasePackage(p.raw);
    if (hasPro(r?.customerInfo)) await waitForServerPro();
    return 'done';
  } catch (e: any) {
    if (e?.userCancelled) return 'cancelled';
    return String(e?.message || 'error');
  }
}

/** "Restore purchases": tells RevenueCat to look up this Google account's subscriptions again. */
export async function restore(): Promise<boolean> {
  const P = rc();
  if (!P) return false;
  try {
    const info = await P.restorePurchases();
    if (hasPro(info)) { await waitForServerPro(); return true; }
    return false;
  } catch { return false; }
}

async function waitForServerPro() {
  for (let i = 0; i < 15; i++) {
    const s = await refreshPlan();
    if (s?.pro) return;
    await new Promise((r) => setTimeout(r, 2000));
  }
}
