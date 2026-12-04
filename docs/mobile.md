# Phones: the PWA and the store app

PseudoIDE reaches phones in two ways. Both run the same compiler, `js/engine.js`.

| | Installable website (PWA) | Store app |
| --- | --- | --- |
| Where | Repo root: `manifest.webmanifest`, `sw.js`, `js/pwa.js`, `css/pwa.css` | `mobile/` (Expo SDK 58, React Native, TypeScript) |
| How people get it | Open the site on a phone → File → Install app (Android) or Share → Add to Home Screen (iPhone) | Google Play and the App Store (not published yet) |
| Ships when | Every push to `main` (Vercel) | An EAS build + store review |
| Docs | [PWA.md](PWA.md) | [mobile/AGENTS.md](../mobile/AGENTS.md), [mobile/docs/](../mobile/docs/) |

## Rules that touch the website

- **Changed `js/engine.js` or `js/examples.js`?** Run `cd mobile && npm run sync-engine` and commit the generated files
  in `mobile/src/engine/generated/`. The "Mobile app" GitHub Action fails if you forget.
- `js/engine.js` must stay self-contained (it is also loaded as a string into the app's WebView).
- Added a file the page needs offline? Add it to `PRECACHE` in `sw.js` and bump `VERSION` (see [PWA.md](PWA.md)).
- `mobile/` is excluded from Vercel by `.vercelignore`.
- The app uses the same Supabase project and gets its public settings from `/api/config`, so don't remove or rename
  that endpoint or the `email_for_login` RPC without updating `mobile/src/state/AuthProvider.tsx`.
