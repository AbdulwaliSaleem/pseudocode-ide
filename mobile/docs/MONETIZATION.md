# Free plan, rewarded ads and PseudoIDE Pro (version 1.1)

Version 1.1 (branch `monetization-1.1`, not released yet) adds a free plan with daily limits. A student or teacher
who reaches a limit can **watch a short rewarded ad for 1 more** or **get PseudoIDE Pro** (a subscription). The full
rules, server checks and the order for switching it on are in the website's
[docs/monetization.md](../../docs/monetization.md). This page covers only the phone app.

The earlier plan (2026-12-05) was "no ads". The owner changed it on 2026-12-09: ads are only ever **rewarded and
chosen by the user** (never banners, never in the middle of something, never in exam mode).

## Everything is switched off by default

Nothing changes for users until **both** switches are on:

1. the database switch `app_config.monetization_enabled` (migration 008), and
2. the website's env var `MONETIZATION_ENABLED=1` (the app reads it from `/api/config` → `monetization.enabled`).

While either is off, `planOn()` is false, every check says yes, no Pro row or PRO tags appear and no ad SDK is
started. So a 1.1 build can ship before the owner switches anything on.

## Files

| File | What it does |
| --- | --- |
| `src/plan/plan.ts` | The plan store (`refreshPlan`, `usePlan`, from the `my_plan()` RPC), `planOn`, `isPro`, `remainingOf`, `themeAllowed`, `unlockHoursLeft`, `allowNewProgram`, the limit-sheet bus (`askLimit` / `useLimitAsk`), `withPlan` (re-runs a Supabase insert after an ad) and `postBuddy` (calls `/api/buddy` with the sign-in token, shows the sheet on 402 and retries once after an ad) |
| `src/plan/LimitSheet.tsx` | The "You've used today's free X. Watch a short ad for 1 more, or get Pro." sheet. Mounted once in `_layout.tsx` inside `ExamProvider`. Never offers an ad during an exam. Also refreshes the plan and sets up purchases on sign-in, and moves back to "Match my phone" when an ad-unlocked theme runs out |
| `src/plan/ads.ts` | AdMob rewarded ads (`react-native-google-mobile-ads`): family-safe settings, consent (UMP), server-side verification |
| `src/plan/purchases.ts` | Google Play subscriptions through RevenueCat (`react-native-purchases`): offerings, buy, restore |
| `src/app/pro.tsx` | The Pro screen: what Pro gives, the monthly and yearly prices from Google Play, Buy, **Restore purchases** |

Where the limits are used: `src/buddy/api.ts` and `src/practice/api.ts` (AI help, practice questions, practice
exam, exam marking, AI-written class tasks with `purpose: 'class_task'`), `src/classes/api.ts` (`createClass`,
`createAssignment`), `src/components/ThemePicker.tsx` (PRO tag, 24-hour unlock), `src/components/NewProgramSheet.tsx`
and the Code tab's "New note" (10 programs), `src/state/ProgramBackup.tsx` (state `tooMany` when the server refuses
an 11th backed-up program), and the Pro row in `src/app/(tabs)/account.tsx`.

## Ads (AdMob)

- App ID `ca-app-pub-9405695981004482~3563902417` is in `app.json` (plugin `react-native-google-mobile-ads`). The real
  rewarded unit `ca-app-pub-9405695981004482/7175844369` is in `app.json` → `extra.admob.rewardedAndroid`.
- **Only production builds use the real unit.** Dev builds (`__DEV__`), EAS `preview` builds and the GitHub test APK
  set `EXPO_PUBLIC_ADS_TEST=1`, so they show Google's test ad (`TestIds.REWARDED`). Never tap real ads yourself.
- Every request: content rating G, non-personalised ads (`requestNonPersonalizedAdsOnly`), and the age treatment
  `child` (or `teen` with `EXPO_PUBLIC_AD_AGE_TREATMENT=teen`). Consent is asked with Google's UMP form first.
- The reward is given by the **server**, not the app: the ad carries the user id and the feature as server-side
  verification data, Google calls `https://pseudocodecompiler.vercel.app/api/ad-reward`, which checks Google's
  signature and adds 1 credit. The app then polls `my_plan()` for a few seconds.
- Ads are Android only. Expo Go, the web build and iPhone have none (the sheet just offers Pro).

## Subscriptions (RevenueCat + Google Play Billing)

- Products `pseudoide_pro_monthly` and `pseudoide_pro_yearly`, entitlement `pro`. US$1.99 a month and US$14.99 a
  year, but the app never shows a fixed price: it shows Google Play's `priceString` in the user's own currency.
- The RevenueCat app user id is the Supabase user id, so Pro follows the account to the website.
- RevenueCat tells the server through `api/billing-webhook.js?provider=revenuecat`, which writes `entitlements`.
- Needs `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` (public SDK key, safe in the app). Without it the Pro screen says
  "Subscriptions are not available in this version of the app yet."
- **Restore purchases** is on the Pro screen.

## Needs a development build

Both SDKs are native modules. They do nothing in Expo Go (the app checks and skips them). Test with a dev build
(`npx expo run:android` or an EAS development build) or the GitHub test APK.

## Play Console (before releasing 1.1)

Declare **Contains ads: Yes** and **In-app purchases: Yes**, update the Data safety form (see
[DATA-SAFETY.md](DATA-SAFETY.md)) and check the Families / target audience answers. Full list in
[../../docs/deploy.md](../../docs/deploy.md).
