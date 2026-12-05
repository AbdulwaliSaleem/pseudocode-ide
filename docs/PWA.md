# PWA (install the website as a phone app)

The website can be installed on phones as a Progressive Web App: an icon on the home screen, full screen, and it
still opens offline. **It is mobile only on purpose:** desktop browsers never offer to install it.

## Files

| File | What it does |
| --- | --- |
| `manifest.webmanifest` | App name, icons (normal + maskable), colours, `display: standalone`, portrait. |
| `sw.js` | Service worker: offline support (rules below). Has a `VERSION` constant. |
| `js/pwa.js` | Registers the service worker, keeps Chrome's install prompt, shows **File → Install app** and a one-time banner; on iPhone shows "Share → Add to Home Screen" steps. Also shows the first-visit welcome tour (`initTour`, key `pide.onboarded`). Does not touch `js/app.js`. |
| `css/pwa.css` | Notch-safe top bar when installed, install banner, iOS sheet and welcome tour styles. |
| `index.html` `<head>` | Apple/Android meta tags and a small inline script that links the manifest **only** on touch screens or windows ≤ 860 px (`window.PSEUDO_PWA.mobile`). |
| `vercel.json` | Serves `sw.js` with `Cache-Control: no-cache` so updates are picked up; correct manifest content type. |
| `assets/brand/icon-maskable-*.png`, `apple-touch-icon.png` | Icons with a solid background for Android masks and iOS. |

## Offline rules (sw.js)

1. `/api/*`, `/_vercel/*`, Supabase and any non-GET request: always network, never cached.
2. Files from this site: **network first**, cache as fallback. The site has no build step or hashed file names, so a
   cached `app.js` next to a fresh `index.html` could break after a deploy. Network first means online users always get
   the latest deploy, and offline users get the last version they loaded.
3. Monaco (jsDelivr, versioned URL) and Google Fonts: cache first.

## When you change the website

- Added a new JS/CSS file that the page needs offline? Add it to `PRECACHE` in `sw.js` and bump `VERSION`.
  (Network-first caching will also pick it up after one online visit, so forgetting is not fatal.)
- Changed the Monaco version in `index.html`? Nothing to do; the new URL is cached on first use. Bump `VERSION` to
  drop the old copy.
- Never cache API responses or anything user-specific.

## Testing

```bash
node tools/serve.js 5791     # service workers work on http://localhost
```
Open Chrome DevTools → device toolbar (phone size) → reload → Application tab: the manifest should load and the service
worker should be activated. Tick "Offline" and reload: the IDE should still open. At desktop size there should be no
manifest link. On a real phone, the live site shows **File → Install app** (Android) or the Share-sheet steps (iPhone).

## PWA vs the store app

The PWA is the quick way to get PseudoIDE on a phone today. The React Native app in `mobile/` is for Google Play and
the App Store (see `mobile/AGENTS.md`). Both use the same compiler, `js/engine.js`.
