# Testing the app

## Automated (run before every push: `npm run verify`)

| Command | What it checks |
| --- | --- |
| `npm run check-engine` | `src/engine/generated/` matches `../js/engine.js` and `../js/examples.js` |
| `npm run test:bridge` | The WebView bridge script with the real engine (run, input, errors, check, format, files) |
| `npm run test:editor` | Syntax colouring (tokens rebuild every example exactly), undo/redo history, share links, program backup merging, reminder times, Urdu covering every app string, and screen reader labels on every screen |
| `npm run typecheck`, `npm run lint` | TypeScript strict and Expo's lint rules (incl. React Compiler rules) |

## In a desktop browser (agents can do this)

The app runs on web for testing: `HiddenWebView.web.tsx` swaps the WebView for a sandboxed iframe, so Run, Stop,
interactive INPUT and live errors all work. Store screenshots are made this way.
```bash
npx expo install react-native-web        # once (don't commit if you only need it for a check)
EXPO_PUBLIC_SUPABASE_URL=http://fake-sb.local EXPO_PUBLIC_SUPABASE_ANON_KEY=anon \
  npx expo export --platform web --output-dir /tmp/pseudoide-web
PLAYWRIGHT=<path to playwright/index.mjs> node scripts/e2e-web.mjs /tmp/pseudoide-web
PLAYWRIGHT=<path to playwright/index.mjs> node scripts/e2e-accounts.mjs /tmp/pseudoide-web
```
`scripts/e2e-web.mjs` goes through the welcome tour, runs a program with the Input tab and interactively, stops an
endless loop, checks runtime and live errors, then the website's tools: flowchart, debugger, Files, an example's
tests (all 10 pass), a Markdown note, switching to Urdu and back, and the tablet layout.
`scripts/e2e-accounts.mjs` uses a fake Supabase (`scripts/dev/fake-supabase.mjs`, so the build must point at
`http://fake-sb.local`): sign-in, programs backed up to the account, a student joining a class and handing in, a
teacher's results, and Report a problem. Both run in CI (`web-e2e` in `.github/workflows/mobile.yml`).
Both launch full Chromium (`channel: 'chromium'`, not Playwright's headless shell) with
`--enable-features=IsolateSandboxedIframes`: otherwise headless Chromium runs the engine's
sandboxed iframe in the page's own process, so the endless-loop check freezes the page (a phone runs the engine in its
own WebView, so the app itself is fine).
Neither can check native-only things (keyboard, Back button, real fonts, notifications, camera).

## On a cheap Android phone (owner, before each store release)

**Getting the app onto the phone without Expo or Play:** GitHub builds a test APK
(`.github/workflows/android-apk.yml`) on every push to `main` that touches the app, and on demand from
Actions → "Android test APK" → Run workflow. Open the latest green run, download **pseudoide-test-apk** under
Artifacts (a .zip), unzip it on the phone, tap the .apk and allow "Install unknown apps" for your browser or Files app.
It is signed with a debug key: fine for testing, never upload it to Play. Over-the-air updates are off in it until
`eas update:configure` has been run.

Use the slowest Android phone you can borrow (2–3 GB RAM). Install a **preview** build
(`npx eas-cli@latest build -p android --profile preview`), not Expo Go, so it behaves like the store app.

- [ ] First launch shows the welcome tour; Skip and Start coding both work; it doesn't come back after a restart.
- [ ] Typing in the editor: colours stay exactly under the letters (no doubled or shifted text) at code sizes 12, 14 and 18.
- [ ] Type past the right edge: the editor scrolls sideways and keeps the caret visible. Long programs (paste 150+ lines) still type smoothly.
- [ ] The keyboard never covers the key row; the key row inserts at the caret; undo/redo work.
- [ ] Type `<-`: it becomes `←`.
- [ ] Run the Welcome example; run it with an empty Input box and answer in the Output tab.
- [ ] `WHILE TRUE DO … ENDWHILE`: the app stays responsive and Stop works; Run works again after.
- [ ] A program that prints in a big loop doesn't freeze the app.
- [ ] Runtime error → Show line jumps to the right line, which is marked red.
- [ ] Android Back from Output goes to Code; Back again leaves the app.
- [ ] Rotate / split screen / dark ↔ light mode: nothing breaks.
- [ ] Airplane mode: writing and running still work; Account says it can't connect.
- [ ] Sign in, sign out; Delete my account (with a throwaway account) removes it.
- [ ] TalkBack on: buttons are read with sensible names; a finished run is announced.
