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

New env vars (none needed while it is off): `MONETIZATION_ENABLED` (`1` turns the server checks on),
`SUPABASE_SERVICE_ROLE_KEY` (secret), `REVENUECAT_WEBHOOK_AUTH` (secret), `PADDLE_WEBHOOK_SECRET` (secret),
`PADDLE_CLIENT_TOKEN`, `PADDLE_ENV` (`sandbox`/`production`), `PADDLE_PRICE_MONTHLY`, `PADDLE_PRICE_YEARLY`,
`WEB_ADS_PROVIDER` (default `none`). Webhooks: `/api/billing-webhook?provider=revenuecat` and `?provider=paddle`;
AdMob SSV callback: `/api/ad-reward`. Play Console: declare **Contains ads** and **In-app purchases**, and create the
subscriptions `pseudoide_pro_monthly` (US$1.99) and `pseudoide_pro_yearly` (US$14.99) with local prices.
