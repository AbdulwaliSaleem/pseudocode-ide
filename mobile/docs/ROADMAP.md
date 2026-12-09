# Mobile app roadmap

Keep this current: move items to Done when they ship, and add limitations you discover.

## Done (v1.0.0)

- Code screen: editor with `<-` → `←`, symbol/keyword bar above the keyboard, live error bar, format, Run/Stop,
  Input box, interactive INPUT in the Output tab, error card with "Show line".
- Runs the website's own compiler (synced from `js/engine.js`) in a hidden WebView.
- Examples (from `js/examples.js`), syntax guide with Insert/Copy, programs saved on the phone, virtual files kept
  between runs.
- Sign in with the website account (email or username). Settings: theme, code size, strict mode, interactive input.
- EAS build profiles, app icons and splash, CI checks.

## Done: launch must-haves (2026-12-05)

- Privacy policy (`../../privacy.html`), Data safety answers (`DATA-SAFETY.md`), account deletion in the app (Account →
  Delete my account) and on the web (`../../delete-account.html`, Supabase `delete_my_account()`, migration 004).
- Undo/redo (`src/editor/history.ts`, buttons on the key row).
- Syntax colours, line numbers, current/error line marks, no wrapping (`src/components/CodeEditor.tsx`).
- Crash reporting with Sentry (off until the DSN is set) and a friendly crash screen (`MONITORING.md`).
- First-run welcome tour (`src/components/WelcomeTour.tsx`).
- Over-the-air updates (`expo-updates`, `UPDATES.md`; needs `eas init` + `update:configure` by the owner).
- Accessibility pass: 44+ touch targets, AA contrast, screen-reader announcements, Android Back (`ACCESSIBILITY.md`).
- Output batching and a 30,000-character on-screen cap so print-heavy programs don't freeze cheap phones.
- Store assets and listing text (`../store/`), new adaptive icon, testing checklist (`TESTING.md`).
- Web build for testing and screenshots (`HiddenWebView.web.tsx`, `scripts/e2e-web.mjs`, `scripts/store-screenshots.mjs`).

## Built, not released: version 1.1 free plan (2026-12-10)

- Free plan limits, rewarded ads (AdMob) and PseudoIDE Pro (RevenueCat / Google Play) on branch
  `monetization-1.1`, switched off by default. See `MONETIZATION.md`. Before release: RevenueCat key, Play
  subscription products, AdMob SSV, the Play "Contains ads" / "In-app purchases" declarations and `DATA-SAFETY.md`.

## Next (suggested order)

1. Owner tasks before the first release (see `STORE-RELEASE.md`): Expo login (`eas init`, `update:configure`),
   Sentry keys, support email in `privacy.html`, package name decision, test on a cheap Android phone.
2. Done 2026-12-05: **Tests tab:** test cases and verdicts like the website (`planTests`/`makeProvider` are in the engine already).
3. Done: sign-up and password reset inside the app.
4. Done 2026-12-05: **Classes** for students and teachers (same Supabase tables/RPCs as `js/classroom.js`).
5. Done 2026-12-06: programs backed up to the account (sync across devices, `src/state/ProgramBackup.tsx`).
6. Done 2026-12-06 (drawn characters too): buddy extras from the website: practice questions, marking, past paper links, drawn characters (the app has the
   chat only). Done 2026-12-05: Buddy tab with AI answers and all website themes; practice questions, marking and past papers.
7. Done 2026-12-06: Files screen, share programs, "Report a problem" and "Rate the app".
8. Done 2026-12-05: exam mode, flowcharts (reusing `js/flowchart.js`), debugger and trace table.
9. Done 2026-12-06: notifications (reminders), tablet two-pane layout, Urdu translation.

## Known limitations

- The colour overlay is verified in a browser, not yet on a physical phone: if colours drift on some phone, turn off
  Account → Syntax colours and report the phone model.
- Undo history lives in memory: it's lost when the app is closed (programs themselves are saved).
- `check`/`format` don't run while a program is running.
- Nothing has been tested on a physical device by an agent: the owner tests with Expo Go.
