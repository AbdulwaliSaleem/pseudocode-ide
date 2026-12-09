/**
 * Rewarded ads (AdMob, react-native-google-mobile-ads). Android only, and never during an exam (LimitSheet checks).
 *
 * - The reward is granted by OUR server, not here: AdMob calls the website's /api/ad-reward (Server-Side Verification)
 *   with user_id = the Supabase user id and custom_data = the feature. The app then waits for my_plan() to show it.
 * - Family-safe: content rating G, non-personalized ads only, and the age treatment below for every request
 *   (many users are under 18; we don't ask ages, so every request is treated as possibly a child).
 * - Consent: Google's UMP form (AdsConsent.gatherConsent) runs once before the first ad, where the law needs it.
 * - Ad unit: Google's TEST unit in development and preview builds (EXPO_PUBLIC_ADS_TEST=1, set in eas.json) so the
 *   owner never sees real ads on their own phone; the real unit from app.json extra.admob in production builds.
 * - Expo Go and the web have no AdMob native module, so ads are simply unavailable there.
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { refreshPlan, creditsOf, themeAllowed } from './plan';

let lib: any = undefined;
function ads(): any {
  if (lib !== undefined) return lib;
  lib = null;
  if (Platform.OS !== 'android' || Constants.executionEnvironment === 'storeClient') return lib;
  // Loaded lazily: the native module is missing in Expo Go and on the web.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  try { lib = require('react-native-google-mobile-ads'); } catch { lib = null; }
  return lib;
}

const extra = (Constants.expoConfig?.extra ?? {}) as { admob?: { rewardedAndroid?: string } };
export const ADS_TEST = __DEV__ || process.env.EXPO_PUBLIC_ADS_TEST === '1';
/** 'child' (default) or 'teen': how Google treats every ad request. */
const AGE = process.env.EXPO_PUBLIC_AD_AGE_TREATMENT === 'teen' ? 'teen' : 'child';

function rewardedUnit(): string | null {
  const m = ads();
  if (!m) return null;
  if (ADS_TEST) return m.TestIds.REWARDED;
  return extra.admob?.rewardedAndroid || null;
}

export const adsSupported = () => !!rewardedUnit();

let ready: Promise<boolean> | null = null;
function init(): Promise<boolean> {
  if (ready) return ready;
  ready = (async () => {
    const m = ads();
    if (!m) return false;
    try {
      await m.default().setRequestConfiguration({
        maxAdContentRating: m.MaxAdContentRating.G,
        ageRestrictedTreatment: AGE,
      });
      try { await m.AdsConsent.gatherConsent(); } catch { /* no form needed, or offline: non-personalized ads only anyway */ }
      await m.default().initialize();
      return true;
    } catch { ready = null; return false; }
  })();
  return ready;
}

/** Shows one rewarded ad for `feature` (e.g. 'ai_help' or 'theme:ocean'). True once the server has the reward. */
export async function showRewarded(feature: string, userId: string): Promise<boolean> {
  const m = ads(), unit = rewardedUnit();
  if (!m || !unit || !(await init())) return false;
  const before = creditsOf(feature);
  const earned = await new Promise<boolean>((resolve) => {
    const ad = m.RewardedAd.createForAdRequest(unit, {
      requestNonPersonalizedAdsOnly: true,
      serverSideVerificationOptions: { userId, customData: feature },
    });
    let got = false;
    const offs: (() => void)[] = [];
    const done = (v: boolean) => { offs.forEach((f) => f()); resolve(v); };
    offs.push(ad.addAdEventListener(m.RewardedAdEventType.LOADED, () => { ad.show().catch(() => done(false)); }));
    offs.push(ad.addAdEventListener(m.RewardedAdEventType.EARNED_REWARD, () => { got = true; }));
    offs.push(ad.addAdEventListener(m.AdEventType.CLOSED, () => done(got)));
    offs.push(ad.addAdEventListener(m.AdEventType.ERROR, () => done(false)));
    ad.load();
  });
  if (!earned) return false;
  // Wait for the server (AdMob's callback usually arrives within a few seconds).
  for (let i = 0; i < 12; i++) {
    const s = await refreshPlan();
    if (feature.includes(':') ? themeAllowed(feature.split(':')[1], false, s) : creditsOf(feature, s) > before) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}
