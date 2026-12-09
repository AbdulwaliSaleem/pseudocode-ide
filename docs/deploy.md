# Deploying and environment variables

## Vercel

- The project is deployed on Vercel at https://pseudocodecompiler.vercel.app.
- Every push to `main` deploys automatically, usually within about a minute. Check that a change is live by fetching
  the changed file, for example `curl -s https://pseudocodecompiler.vercel.app/js/app.js | grep <something new>`.
- There is no build command. Vercel serves the repo's static files, and the files in `api/` become serverless functions.
- Phone app releases for Google Play: `.github/workflows/android-release.yml` (push the `android-release` branch)
  builds an unsigned `.aab` onto the `release-build` branch; sign it with the upload key (mobile/docs/STORE-RELEASE.md).
- `vercel.json` gives `api/buddy.js` up to 300 seconds, because marking a whole exam can be slow. To see why an AI call
  failed, open the deployment's **Logs** in Vercel and look for "Exam marking failed" or "Gemini stopped early".
- `vercel.json` also serves `sw.js` with `Cache-Control: no-cache` (so a new service worker is picked up) and the
  manifest with its proper content type. `.vercelignore` keeps `mobile/` out of the deployment.
- The phone app in `mobile/` is not deployed by Vercel. It is built with EAS and published to the stores:
  [mobile/docs/STORE-RELEASE.md](../mobile/docs/STORE-RELEASE.md).
- **Web Analytics** is switched on. `index.html` loads `/_vercel/insights/script.js`, but not on localhost.
  `@vercel/analytics` in `package.json` is only there for the Vercel integration. Nothing imports it.

## Environment variables (Vercel → Project → Settings → Environment Variables)

| Name | Needed for | Notes |
| --- | --- | --- |
| `GEMINI_API_KEY` | AI buddy answers, practice questions, exam mode, marking | Secret. Only here, never in the repo or chat. Without it the buddy falls back to built-in rules, and the AI features are hidden or disabled |
| `GEMINI_MODEL` | Optional | Default `gemini-flash-lite-latest` |
| `GEMINI_EXAM_MODEL` | Optional | Model for teachers' Mark an exam (`api/buddy.js` mode `exam`). Default `gemini-flash-latest`, which reads handwriting and marks more carefully. Falls back to `GEMINI_MODEL` if it fails quickly |
| `SUPABASE_URL` | Accounts, classrooms, per-account progress | Public |
| `SUPABASE_ANON_KEY` | Same | Public by design (RLS protects the data) |

Redeploy after changing an env var.

## Link preview

The `og:` and `twitter:` meta tags in `index.html` use `assets/brand/og-image.png`. If you change the site name or
address, update them.

## Domain

`pseudocodecompiler.vercel.app` is the production domain. `pseudocode-ide.vercel.app` is **someone else's** site, so
don't link to it.

## Version 1.1 monetization (branch `monetization-1.1`, not live)

Everything below is for when the owner decides to switch the free plan on. Nothing is needed while it is off. Rules and
the switch-on order: [monetization.md](monetization.md). Phone app details: [mobile/docs/MONETIZATION.md](../mobile/docs/MONETIZATION.md).

### Vercel env vars

| Name | Secret? | What |
| --- | --- | --- |
| `MONETIZATION_ENABLED` | no | `1` turns the server checks on (the database switch must be on too) |
| `SUPABASE_SERVICE_ROLE_KEY` | **yes** | Lets `api/` write credits and Pro (`grant_ad_reward`, `set_entitlement`, `refund_feature`). An `sb_secret_…` key also works |
| `REVENUECAT_WEBHOOK_AUTH` | **yes** | The Authorization header value you type in RevenueCat → Webhooks |
| `PADDLE_WEBHOOK_SECRET` | **yes** | Paddle → Developer tools → Notifications → the destination's secret key |
| `PADDLE_CLIENT_TOKEN` | no (client-side token) | Paddle → Developer tools → Authentication → client-side token |
| `PADDLE_ENV` | no | `sandbox` (default) or `production` |
| `PADDLE_PRICE_MONTHLY`, `PADDLE_PRICE_YEARLY` | no | Paddle price IDs (`pri_…`) for US$1.99/month and US$14.99/year |
| `WEB_ADS_PROVIDER` | no | `none` (default). Only `mock` exists; a real web ad provider is future work |
| `BILLING_PROVIDER` | no | Default webhook provider when the URL has no `?provider=` (default `revenuecat`) |

Never put any of these in the repo or the app. The phone app only gets public values (below).

### AdMob (owner, in the AdMob console)

- App `ca-app-pub-9405695981004482~3563902417`, rewarded unit `ca-app-pub-9405695981004482/7175844369` (both already in
  `mobile/app.json`; dev, preview and test-APK builds use Google's test ads instead).
- Rewarded unit → **Server-side verification**: turn it on with the callback URL
  `https://pseudocodecompiler.vercel.app/api/ad-reward`. Without this no ad ever gives a reward.
- App settings → **Max ad content rating: G**. Blocking controls → turn off sensitive categories.
- App settings → **Users under 13 / mixed audience**: mark the app as having users under the age of consent (the app
  already asks for child-directed treatment and non-personalised ads on every request).
- Privacy & messaging → create the **GDPR consent message** (and US states message) for the app, so the UMP form the
  app calls has something to show.

### RevenueCat + Google Play (Android subscriptions)

1. Play Console → Monetize → Subscriptions: create `pseudoide_pro_monthly` (base price US$1.99, auto-converted local
   prices) and `pseudoide_pro_yearly` (US$14.99). Play needs a release with the BILLING permission first (any 1.1 build
   uploaded to internal testing; the RevenueCat SDK adds it).
2. RevenueCat: new project → Android app with package `com.abdulwalisaleem.pseudoide` and a Google service-account key
   (RevenueCat's guide). Entitlement **`pro`** with both products; an offering `default` with the two packages.
3. Copy the **public** Android SDK key (`goog_…`) into the EAS env var `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` for the
   `production` profile (and `preview` for testing). It is public; it is not a secret.
4. RevenueCat → Integrations → Webhooks: URL `https://pseudocodecompiler.vercel.app/api/billing-webhook?provider=revenuecat`,
   Authorization header = the value of `REVENUECAT_WEBHOOK_AUTH`.

### Paddle (website subscriptions)

Two ways; keep only one switched on:

- **A. Paddle webhooks straight to us (built in).** Paddle → Notifications → new destination
  `https://pseudocodecompiler.vercel.app/api/billing-webhook?provider=paddle` with the `subscription.*` events.
  Set `PADDLE_WEBHOOK_SECRET`, `PADDLE_CLIENT_TOKEN`, `PADDLE_ENV`, both price IDs.
  Add `pseudocodecompiler.vercel.app` to Paddle → Checkout → Website approval.
- **B. Paddle through RevenueCat's Paddle integration.** Connect Paddle in RevenueCat; RevenueCat's webhook (above)
  then also reports web purchases. Leave `PADDLE_WEBHOOK_SECRET` unset so our Paddle endpoint refuses everything, but
  keep `PADDLE_CLIENT_TOKEN` and the price IDs for the checkout.

Test with `PADDLE_ENV=sandbox` and Paddle's sandbox test cards before switching to production.

### Play Console declarations (before releasing app 1.1)

- App content → **Ads: Yes, my app contains ads**.
- Store listing / pricing: **In-app purchases: Yes** (shown as "Contains ads · In-app purchases").
- App content → **Advertising ID**: Yes, used for advertising (the Ads SDK adds the AD_ID permission).
- Data safety: the new rows in `mobile/docs/DATA-SAFETY.md` → "Version 1.1", and update `privacy.html` the same day.
- Target audience stays 13+; check the Families questions again after adding ads.
