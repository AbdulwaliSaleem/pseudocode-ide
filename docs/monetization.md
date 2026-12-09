# Free plan, rewarded ads and PseudoIDE Pro (version 1.1)

Built on the branch `monetization-1.1`. **Everything is switched off** until the owner turns it on (see "Switching it
on"). While it is off, the website and the apps behave exactly as before.

## The rules (decided by the owner, 2026-12-09)

Pro = no limits and no ads. Prices: US$1.99 a month, US$14.99 a year, always **shown in the user's own currency** (the
app shows Google Play's localized price; the website shows Paddle's localized price). Never hard-code a price in the UI.

| Who | Feature | Free plan | One watched ad gives | Feature id |
| --- | --- | --- | --- | --- |
| Students | AI help (buddy chat, hints, "explain my error", practice questions) | 3 a day | 1 more use | `ai_help` |
| Students | Practice exam mode | 1 a day | 1 more exam | `exam` |
| Students | Saved programs | 10 | (Pro only) | `programs` |
| Everyone | Themes (and the buddy that comes with each) | Midnight, Daylight, High Contrast; rare themes earned with badges stay earned | that theme for 24 hours | `theme:<id>` |
| Teachers | Classes | 1 (archived ones count) | 1 more class | `class_create` |
| Teachers | New tasks (new, copied or AI-written) | 1 a day per class | 1 more task | `task_create` |
| Teachers | AI-written tasks ("Write it with AI") | 0 | 1 more use | `ai_task` |
| Teachers | Mark an exam (AI) | 1 a day | 1 more use | `mark_exam` |
| Teachers | Students per class | 30 | (Pro only) | `class_students` |
| Teachers | Export grades (CSV, printable PDF report) | Pro only | (Pro only) | `export` |

Always free: running code, the editor, examples, the syntax guide, joining a class, and marking an answer to a practice
question (that question was already counted when it was written). **Ads are never shown during an exam.**

- "A day" = **00:00 to 24:00 UTC** (`private.utc_day()` in the database). The app and site say "midnight UTC".
- Unused ad credits are capped at 5 per feature (`max_ad_credits`), so nobody can stockpile.
- Limits live in the database row `app_config.free_limits` (JSON), so they can be changed without a release.
- Grandfathering: nothing is ever taken away. A teacher who already has 3 classes keeps them, a class with 40 students
  keeps them, and a backup with 15 programs can stay or shrink; the limits only stop *new* ones.

## How it is enforced (server side)

- **Database** (`supabase/migrations/008_monetization.sql`): tables `app_config`, `entitlements`, `feature_usage`,
  `ad_credits`, `ad_rewards`, `timed_unlocks`. Users can only read their own rows.
  - `consume_feature(feature)` (signed-in users): Pro → free use → ad credit, atomically. Returns
    `{ allowed, source: off|pro|free|credit|none, remaining, credits, limit }`.
  - `my_plan()`: everything the screens show (switch, Pro, today's uses, credits, unlocks, limits).
  - Triggers on `classes`, `assignments`, `class_members` and `user_programs` check the class, task, student and program
    limits. A blocked insert raises a friendly MESSAGE (older apps show it as it is) with DETAIL `plan_limit:<feature>`,
    which the new website and app turn into the "watch an ad or get Pro" sheet.
  - `class_results(class)` returns a class's grades for export, Pro only while the switch is on.
  - Service role only: `grant_ad_reward`, `set_entitlement`, `refund_feature`.
- **`api/buddy.js`**: when `MONETIZATION_ENABLED=1` every metered AI request needs `Authorization: Bearer <Supabase access
  token>` and calls `consume_feature` first. Answers `401 { signIn: true }` (sign in first) or `402 { error, limit }`
  (used up). If Gemini then fails, the use is given back (`refund_feature`). Which feature a request uses:
  chat and practice/convert → `ai_help`; practice with `exam: true` → `exam`; practice/convert with
  `purpose: "class_task"` → `ai_task`; `mode: "exam"` → `mark_exam`; `mode: "mark"` → free.
- **Ad credits come only from the server**: `api/ad-reward.js` receives AdMob's Server-Side Verification callback,
  checks Google's ECDSA signature (keys from `https://www.gstatic.com/admob/reward/verifier-keys.json`), then calls
  `grant_ad_reward` once per `transaction_id`. The app passes the Supabase user id as SSV `user_id` and the feature as
  `custom_data`.
- **Pro comes only from purchase webhooks**: `api/billing-webhook.js?provider=revenuecat` (Google Play through
  RevenueCat) and `?provider=paddle` (website). Providers are files in `api/_lib/providers/` with `verify()` and
  `changes()`, so another one can be added or swapped. School licences: the owner runs
  `select set_entitlement('<user id>', 'school', null, 'School name');` in the SQL Editor (null = no end date).

Known gap (accepted): a teacher could make practice questions as a student-style request (counts as `ai_help`, 3 a day)
instead of `ai_task`. It costs the same AI time, so it was left.

## Website (js/plan.js → `window.Plan`)

- Reads `/api/config` → `monetization` (`enabled`, `webAds`, `paddle`, `mock`) and `my_plan()`. Both switches must be on.
- `⭐ Get Pro` button in the top bar (only when on; just a star on phones), the Pro screen (`Plan.openPro()`), and the
  limit sheet (`Plan.limitSheet(feature, message, adFeature)`).
- Hooks: `js/buddy.js` (chat and practice), `js/app.js` (exam start, marking headers, `newProgram()` 10-program cap,
  theme picker PRO tags and 24-hour unlocks, falling back to a free theme when an unlock runs out), `js/classroom.js`
  (`withPlan()` for class and task inserts, AI task with `purpose: "class_task"`, Mark an exam, Export grades CSV/PDF).
- Web ads: pluggable `PROVIDERS` in `js/plan.js`. Only `mock` exists. With the default `WEB_ADS_PROVIDER=none` the sheet
  offers only Get Pro on the website (watching ads is in the Android app). A real web rewarded-ad provider needs its own
  server-verified reward before it is added.
- Checkout: Paddle Billing with Paddle.js (`Paddle.PricePreview` for local prices, `Paddle.Checkout.open` with
  `customData.user_id`). Pro is switched on by the Paddle webhook, then the page polls `my_plan()`.

## Android app (mobile/)

See [mobile/docs/MONETIZATION.md](../mobile/docs/MONETIZATION.md): AdMob rewarded ads (family-safe settings, UMP consent,
SSV), RevenueCat subscriptions through Google Play Billing, Restore purchases, and the same limits from the same server.

## Switching it on (owner, in this order)

1. Merge the branch, then run `supabase/migrations/008_monetization.sql` in the Supabase SQL Editor (still off).
2. Set the Vercel env vars (docs/deploy.md), set up the AdMob SSV URL, RevenueCat and Paddle webhooks, and redeploy.
3. Release the 1.1.0 app and wait until most users have it (1.0.0 can't show ads or sign tokens; its AI calls get a
   friendly "sign in / update the app" message once the switch is on).
4. `update public.app_config set value = 'true' where key = 'monetization_enabled';` and set `MONETIZATION_ENABLED=1`.
   To switch off again, set both back.

## Testing locally

`node tools/serve.js 5791 --mock-ai --mock-pay`, then open `http://localhost:5791/?mock=supabase`. `--mock-pay` switches
the free plan on with `tools/dev/billing-mock.js` (an in-memory copy of the migration's rules), a 5-second fake ad and a
fake checkout (prices shown as "PKR … (test)"). `POST /api/dev-billing { op: "reset" | "setPro" | "enable", uid }` resets
or changes the fake plan. `npm test` also runs `tests/billing.test.js` (SSV and Paddle signatures, webhook parsing).
