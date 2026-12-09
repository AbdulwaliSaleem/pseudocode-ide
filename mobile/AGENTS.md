# AGENTS.md: PseudoIDE mobile app (`mobile/`)

Instructions for any AI agent (Claude, Codex, Cursor, Copilot…) or person working on the phone app.
Read this whole file before changing anything in `mobile/`. **Keep it true:** if you change how something
works, update this file and the matching page in `mobile/docs/` in the same commit (see "Maintaining these docs").

## Owner rules (same as the root [AGENTS.md](../AGENTS.md); they apply here too)

1. The owner is the only author of every commit: **never add `Co-Authored-By`** or any "generated with" line.
2. Commit and push to `main` after each finished piece of work, with a plain-English message. Run `npm run verify` first
   (and `npm test` at the root if you touched `js/`).
3. No secrets in the repo or the app bundle.
4. Keep the docs current in the same commit (this file, `docs/`, and the root `docs/changelog.md`).

## What this is

PseudoIDE is a Cambridge O Level 2210 / IGCSE 0478 pseudocode IDE. The repo has two front ends that share one compiler:

| Part | Where | Tech | Ships to |
| --- | --- | --- | --- |
| Website (+ installable PWA on phones) | repo root (`index.html`, `js/`, `css/`, `api/`) | Plain JS, no build step | Vercel: https://pseudocodecompiler.vercel.app |
| Phone app | `mobile/` | Expo SDK 58, React Native 0.88, Expo Router, TypeScript | Google Play and the App Store (via EAS) |

The PWA is documented in `../docs/PWA.md`. This file is about `mobile/`.

## The one rule: the compiler lives in `../js/engine.js`

The app does **not** have its own compiler. `scripts/sync-engine.js` copies the website's `js/engine.js` and
`js/examples.js` into `src/engine/generated/` (as strings/data). Never edit `src/engine/generated/*` by hand.

- Changed `js/engine.js` or `js/examples.js`? Run `npm run sync-engine` in `mobile/` and commit the generated files.
- CI (`.github/workflows/mobile.yml`) fails with "Engine copy is up to date" if you forget.
- `npm start` / `npm run android` / `npm run ios` sync automatically first.

How programs run: a hidden WebView hosts the engine (Hermes can't safely compile code at runtime, and a WebView
lets Stop kill endless loops). Full details, message protocol and gotchas: `docs/ENGINE-BRIDGE.md`.

## Commands (run inside `mobile/`)

```bash
npm install                 # first time
npm start                   # sync engine + start Expo; scan the QR code with Expo Go on a phone
npm run verify              # everything CI runs: check-engine, test:bridge, typecheck, lint
npm run sync-engine         # copy ../js/engine.js + ../js/examples.js into src/engine/generated/
npm run test:bridge         # runs the WebView bridge script in Node against the real engine
npm run test:editor         # syntax colouring + undo/redo logic
node scripts/e2e-web.mjs    # end-to-end checks in Chrome against the web build (docs/TESTING.md)
npx expo install <package>  # ALWAYS use this (not npm install <pkg>) so versions match the SDK
npx expo-doctor             # diagnose dependency/config problems
```

Run `npm run verify` before you say a task is done. For UI changes also run the web end-to-end check
(`docs/TESTING.md`): the app runs in a desktop browser with the real engine. There is no device in CI, so also say
what you could not test on a phone.

## Layout

```
mobile/
  AGENTS.md            ← you are here (CLAUDE.md just points here)
  README.md            ← human quick start (run on your phone, build, publish)
  app.json             ← app name, ids (com.abdulwalisaleem.pseudoide), icons, splash, plugins
  eas.json             ← EAS build profiles: preview (APK to share), production (store builds), update channels
  metro.config.js      ← Sentry's Expo Metro config (source map Debug IDs)
  store/               ← Play listing text, feature graphic, icon, framed screenshots (raw/ = unframed)
  .env.example         ← optional overrides (EXPO_PUBLIC_* only, never secrets)
  assets/              ← app icon, adaptive icon layers, splash (made from ../assets/brand/icon-master.png)
  scripts/
    sync-engine.js     ← copies the shared engine/examples/keyword lists in (and --check for CI)
    test-bridge.js     ← Node test of the WebView bridge script
    test-editor.js     ← Node test of highlight.ts and history.ts (TypeScript via Babel)
    e2e-web.mjs        ← Chrome end-to-end checks against the web build
    store-screenshots.mjs, store-frames.py ← make the store screenshots and graphics
  docs/
    ENGINE-BRIDGE.md   ← how code runs (WebView), protocol, how to add engine features
    STORE-RELEASE.md   ← step-by-step Play Store + App Store release (accounts, EAS, testing rules)
    DATA-SAFETY.md     ← Play Console Data safety / App content answers (keep in step with ../privacy.html)
    UPDATES.md         ← over-the-air updates (expo-updates / EAS Update)
    MONITORING.md      ← crash reporting (Sentry) and how to switch it on
    ACCESSIBILITY.md   ← touch target, contrast and screen-reader rules
    TESTING.md         ← automated checks, browser e2e, cheap-Android checklist
    MONETIZATION.md    ← version 1.1 free plan, rewarded ads (AdMob) and PseudoIDE Pro (RevenueCat); OFF by default
    ROADMAP.md         ← what's done, what's next, known limitations
  src/
    app/               ← Expo Router screens (every file is a route)
      _layout.tsx      ← providers + root Stack
      (tabs)/_layout.tsx  ← bottom tabs
      (tabs)/index.tsx    ← Code screen (editor | input | output, Run/Stop)
      (tabs)/examples.tsx ← examples from js/examples.js
      (tabs)/programs.tsx ← programs saved on the phone
      (tabs)/account.tsx  ← Supabase sign-in + settings
      reference.tsx       ← syntax guide modal (Insert / Copy snippets)
    engine/
      EngineProvider.tsx  ← hidden WebView + useEngine() (run, stop, sendInput, check, format)
      HiddenWebView.tsx / .web.tsx ← the WebView on phones / a sandboxed iframe on web (tests, screenshots)
      runnerScript.ts     ← JS that runs inside the WebView (plain JS in a string)
      runnerHtml.ts       ← builds the WebView page
      types.ts            ← shared types (errors, messages, examples)
      generated/          ← AUTO-GENERATED copies of the website's engine/examples. Do not edit.
    editor/            ← highlight.ts (syntax colours), history.ts (undo/redo): pure logic, unit tested
    components/        ← CodeEditor (colour overlay + gutter), Console, SymbolBar (key row + undo/redo), CodeText,
                         WelcomeTour, CrashScreen, ui (Button, Segmented, Card)
    state/             ← SettingsProvider (theme), ProgramsProvider (saved programs, files), AuthProvider
    lib/               ← config (site/privacy URLs, Supabase config), supabase client, storage keys, insertBus,
                         monitoring (Sentry)
    plan/              ← version 1.1 (OFF by default): plan.ts (my_plan, limits, askLimit, withPlan, postBuddy),
                         LimitSheet.tsx ("watch an ad or get Pro"), ads.ts (AdMob rewarded), purchases.ts (RevenueCat)
      app/pro.tsx      ← the Pro screen (Google Play prices, Buy, Restore purchases)
    theme/colors.ts    ← dark/light palettes copied from ../css/style.css
```

## Conventions

- **Expo changes every SDK.** Before using an Expo/React Native API, check the docs for the SDK in `package.json`
  (`https://docs.expo.dev/versions/v58.0.0/`) instead of trusting memory. `.claude/settings.json` enables the
  official Expo plugin for Claude Code.
- **Expo Go first.** Only use libraries that are in Expo Go (check `node_modules/expo/bundledNativeModules.json`),
  so the owner can test by scanning a QR code. A library with custom native code needs a development build
  (`eas build --profile development` + `expo-dev-client`): note it in `docs/ROADMAP.md` and tell the owner.
- **Never create or edit `ios/` or `android/`.** They are generated (Continuous Native Generation). Configure
  native things in `app.json` / config plugins. Both folders are git-ignored.
- Routes in `src/app/` only; everything else outside it. Import with the `@/` alias (`@/components/ui`).
- Colours only from `useTheme()` (`src/theme/colors.ts`), never hard-coded in screens. Filled buttons use `accentBtn`.
  Follow `docs/ACCESSIBILITY.md` (44+ touch targets, AA contrast, labels on icon buttons).
- **The editor overlay** (`CodeEditor.tsx`): the TextInput's text is transparent and a coloured `<Text>` sits under it.
  Both must keep identical font, size, line height and padding, and the TextInput must not wrap or scroll by itself.
  Read the comment at the top of the file before touching it, and re-run `npm run test:editor` (tokens must rebuild
  every line exactly) plus the web e2e check.
- Privacy: never send user code, input or output to Sentry or anywhere else. If you add any SDK or data flow, update
  `../privacy.html`, `docs/DATA-SAFETY.md` and the Play form together.
- Copy for students: short, plain, friendly English, the same voice as the website. Error text comes from the engine.
- **Every new piece of wording goes through the translator**: `const t = useT()` then `t('Text')` (or `tr('Text')` outside
  components), and add its Urdu to `src/i18n/ur.ts`. `npm run test:editor` fails if you forget. Use `{name}` placeholders,
  never glue translated pieces together. New screens: also add `READABLE` to the scroll content (tablets).
- TypeScript strict, `npm run lint` clean (the React Compiler lint rules are on: no ref writes during render,
  no synchronous setState in effects).
- Keep the website working: `mobile/` is excluded from Vercel by `../.vercelignore`. Don't change root files
  for the app's sake without checking with the website's owner/agent.

## Data and accounts

- Account deletion: Account → Delete my account calls `delete_my_account()` (migration 004); the web page is
  `../delete-account.html`. Both are required by Google Play and Apple.
- Programs, settings and virtual files are stored on the phone with AsyncStorage. Keys are in `src/lib/storage.ts`
  (`pseudoide.*.v1`), plus `pseudoide.programs.deleted.v1` (tombstones for backup) and `pseudoide.progress.v1[:uid]`.
  If you change a stored shape, bump the key's version and migrate the old data.
- When signed in (and Settings → Back up programs is on), `src/state/ProgramBackup.tsx` keeps a copy of the programs
  and files in Supabase `user_programs` (migration 005): merge on sign-in with `src/lib/programMerge.ts` (newest wins,
  deletions stick), then upload 2.5 s after the last change. Programs on the phone are added to whichever account signs in.
- Accounts use the **same Supabase project and tables as the website** (`../supabase/schema.sql`, row level
  security). The app gets the public URL + anon key from the website's `/api/config` (or `EXPO_PUBLIC_SUPABASE_*`).
  Database changes go in a new numbered migration in `../supabase/migrations/` (the owner runs it in the SQL Editor).
- Sign-in mirrors `../js/classroom.js` (email or username via the `email_for_login` RPC). Sign-up, password reset
  and classes are in the app too.
- No secrets in the app. The Gemini key stays on Vercel; AI features must call the website's `/api/buddy`.
- Free plan (1.1): every `/api/buddy` call goes through `postBuddy` in `src/plan/plan.ts` (sends the sign-in token,
  handles 402 with the limit sheet). Supabase inserts that a plan limit can stop go through `withPlan`. Never show an
  ad during an exam (`useExam().exam`). The server decides limits and rewards; the app only shows them. See
  `docs/MONETIZATION.md`.

## Releasing

Store releases are done with EAS (cloud builds, no Mac needed). The owner's accounts are needed for signing and
submitting: follow `docs/STORE-RELEASE.md`. Bump `version` in `app.json` for each store release (build numbers
auto-increment). Never run `eas submit` or publish an update without the owner's go-ahead.

## Maintaining these docs (for the next agent)

When you finish a change in `mobile/`:
1. Update the section of this file that describes what you changed (layout table, commands, conventions).
2. Update `docs/ROADMAP.md`: move finished items to "Done", add new limitations or ideas.
3. If you changed how code runs or the WebView protocol, update `docs/ENGINE-BRIDGE.md` and `scripts/test-bridge.js`.
4. If you changed release steps, ids or accounts, update `docs/STORE-RELEASE.md`.
5. Add a line to the "Change log" below (newest first, date + one sentence).

## Keyboard rule

Never use KeyboardAvoidingView. Use `useKeyboardPad()` (src/lib/useKeyboardPad.ts) on any screen with a text box, so
the box stays above the keyboard on edge-to-edge Android.

## Change log

- 2026-12-10: Version 1.1 (branch `monetization-1.1`, OFF by default): `src/plan/` (plan store, LimitSheet, AdMob rewarded ads, RevenueCat), `src/app/pro.tsx`, limits wired into buddy/practice API (`postBuddy`), classes (`withPlan`, `purpose: 'class_task'`), ThemePicker (PRO tag, 24-hour unlock), new programs (10) and backup (`tooMany`). app.json 1.1.0 / versionCode 2 with the AdMob plugin and real IDs (test ads in dev, preview and the test APK via `EXPO_PUBLIC_ADS_TEST`). No What's new item yet: add one when the owner switches it on.
- 2026-12-06: `ReportButton` (AI outputs and other people's profiles; `feedback` table with a `[Report: …]` prefix). Classes show pictures and bios (`classDetail` / `studentHome` select `avatar_url, bio`). `monitoring.ts` also reads `extra.sentryDsn`. Store screenshots now include debugger, flowchart, exam marking and 2 tablet shots; old examples/guide/light/buddy shots removed.
- 2026-12-07: Other people's profiles: `src/app/person.tsx` (route `/person?id=&name=`, Stack title Profile), `publicProfile`/`classPeople` in `src/classes/api.ts` (RPCs from migration 007), `openPerson()` and `Classmates` in `src/app/classes.tsx`.
- 2026-12-07: Class settings (`ClassSettings`, screen `settings`) and editing/copying tasks (`NewTask` with `edit`, `Results` Copy to another class) in `src/app/classes.tsx`; `updateClass`, `newJoinCode`, `updateAssignment` in `src/classes/api.ts`. `ClassRow` has `description` and `archived` (migration 007); `studentHome` hides archived classes. Lists select `*` from classes so they work before 007 is run. WHATS_NEW_ID `2026-12c`.
- 2026-12-07: Teachers' New task (`NewTask` in `src/app/classes.tsx`) has Write it with AI: `requestTask({ mode: 'practice', topic, size, brief })`, then the model answer is run with `runCase` to set expected outputs, and the buddy's tests replace the open program's. Website has the same (js/classroom.js `renderNew`). WHATS_NEW_ID is now `2026-12b` (also on the website). `e2e-accounts.mjs` covers it.
- 2026-12-06: Discoverability: 3 more WelcomeTour pages (its `Feature` rows), What's new (`src/lib/whatsNew.ts` + `src/components/WhatsNew.tsx`, settings `whatsNewSeen`, shown from `_layout` to returning users; the tour sets it), `NewPill` with settings `seenNew` (Edit profile, Mark an exam). `scripts/i18n-keys.js` now also reads `title:`/`body:` strings in WelcomeTour and whatsNew. When you add a user-facing feature, add it to whatsNew.ts ITEMS and bump WHATS_NEW_ID.
- 2026-12-06: + asks "Pseudocode program or Markdown note" (`src/components/NewProgramSheet.tsx`, used by the Code and Programs tabs). App only; the website keeps naming files.
- 2026-12-06: Programs tab select mode (header tick button or long press; `removeMany` in ProgramsProvider; `confirmThen` uses `confirm()` on web because `Alert.alert` does nothing there). `e2e-web.mjs` covers it. Migration 006 is applied.
- 2026-12-06: Edit profile (`src/app/profile.tsx`, `src/lib/profile.ts`, `src/components/ProfileAvatar.tsx`; `useAuth().refreshProfile`; migration 006) and teachers' Mark an exam (`src/app/mark-exam.tsx`, `requestExamMark`/`examReport` in `src/practice/api.ts`, API mode `exam`). Both are also on the website (js/classroom.js). `e2e-accounts.mjs` covers them; the fake Supabase gained PATCH, `set_my_username` and storage.
- 2026-12-06: `Toggle` in `src/components/ui.tsx` replaces every `Switch` (off track = theme `muted`, white thumb), because Android's default off track was invisible on light cards. Use `Toggle` for new switches; `test:editor` checks it has a label.
- 2026-12-06: Tests: `scripts/e2e-web.mjs` covers the newer tools; new `scripts/e2e-accounts.mjs` + `scripts/dev/fake-supabase.mjs`; CI job `web-e2e` builds the web app (react-native-web and Playwright installed with --no-save) and runs both.
- 2026-12-06: Screen reader pass (ACCESSIBILITY.md); `test:editor` scans every .tsx for Pressables without `accessibilityRole` and TextInputs/Switches without `accessibilityLabel`. ⋯ → Breakpoint on line N (the gutter stays hidden from screen readers).
- 2026-12-06: Urdu: `src/i18n/` (`useT()` in components, `tr()` elsewhere; English text is the key; `ur.ts`), `settings.language` + `lang` from SettingsProvider (expo-localization for 'system'), picker in Settings and the welcome tour. `scripts/i18n-keys.js` lists wrapped strings; `test:editor` checks each has Urdu with the same `{placeholders}`.
- 2026-12-06: Tablet layout: the Code tab builds `codePanel`/`inputPanel`/`outputPanel`/`debugPanel` and shows code + `side` pane when `wide` (width ≥ 760). Use `show(v)` (not `setView`) to switch panes. New screens: add `READABLE` to the ScrollView/FlatList `contentContainerStyle`. `orientation` stays portrait, but Android 16 ignores that on tablets, so the wide layout covers landscape.
- 2026-12-06: Reminders: `src/lib/reminders.ts` (expo-notifications, local only; ids `practice-daily` and `due-<assignmentId>`), `remindAt.ts` (tested), `useNotificationTaps.ts` (+ `.web.ts` no-op) opens `data.url`. Settings: `practiceReminder`, `reminderHour`, `dueReminders`. `app.json` expo-notifications plugin with `assets/notification-icon.png` (white on transparent). New native module: needs a new store build.
- 2026-12-06: Anonymous usage counts: `src/lib/analytics.ts` (`track(name)`, once per name per launch, to Supabase `app_events`), switched by `settings.analytics` in SettingsProvider. New feature? Call `track('name')` (lower case and _ only) or `bump()`, which tracks too. Update DATA-SAFETY.md if what is sent changes.
- 2026-12-06: Programs backed up to the account: `src/state/ProgramBackup.tsx` (provider inside AuthProvider), `src/lib/programMerge.ts` (tested in `test:editor`), `ProgramsProvider` gained `deleted` tombstones and `replaceAll`; Settings → Back up programs (`settings.backup`); Account shows the backup status and Back up now.
- 2026-12-06: Report a problem (`src/app/report.tsx`, `src/lib/feedback.ts` → Supabase `feedback`) and Rate the app (expo-store-review, falls back to the Play page). Drawn buddy characters: `sync-engine.js` now evaluates the AVATARS block of `js/buddy.js` per theme into `generated/avatars.ts`; `src/buddy/BuddyAvatar.tsx` draws them with react-native-svg (moods: happy, sad, think).
- 2026-12-05: Flowchart (`src/app/flowchart.tsx`, `src/flowchart/html.ts`, visible `HtmlView`), generated `flowchartSource.ts`; ⋯ menu (`ActionSheet`) on the Code header; `src/nav/pendingLine.ts` to jump to a line from other screens; expo-sharing + expo-file-system for sharing PNGs.
- 2026-12-06: Question photos and PDFs: `src/practice/pickFile.ts` (expo-image-picker for camera/gallery, expo-document-picker for PDFs, expo-image-manipulator shrinks photos to 1600 px JPEG). `app.json`: expo-image-picker plugin with microphone off, and `android.blockedPermissions` for storage/media/microphone, so only CAMERA is added. New native modules: needs a new store build.
- 2026-12-05: Markdown notes: a program named `*.md` shows Write/Preview on the Code tab (`Markdown.tsx` renders it), skips live checks and Run, and hides the pseudocode-only tools in ⋯. `CodeEditor` has a `plain` prop (no colours, no auto ←).
- 2026-12-05: Classes: `src/classes/api.ts` (same Supabase tables and `join_class` RPC as js/classroom.js), `useHandIn.ts`, screen `src/app/classes.tsx` (student home; teacher home, class, new task, results), linked from the Account tab. A class task is a program whose `task.assignmentId` is set; the question screen shows Hand in. Tested on web with a fake Supabase REST server in Playwright (routes for auth/token, rest/v1 tables and rpc).
- 2026-12-05: Exam mode: `src/exam/ExamProvider.tsx` (state saved under `pseudoide.exam.v1`, auto-submit at time-up, badges exams/distinctions/perfect), `ExamBar.tsx` on the Code tab, start screen `src/app/exam.tsx`. The answer program has `task.exam` true (hidden tests in `task.tests`, `Program.tests` empty) until submitted or quit. The Buddy refuses help during an exam, like the website.
- 2026-12-05: Practice questions and marking: `src/practice/` (`api.ts` modes practice/convert/mark, `usePractice.ts` openPractice + markPractice, `types.ts` Task on `Program.task`), screens `src/app/practice.tsx` (form) and `src/app/question.tsx` (question, Mark my answer, model answer, last marking). Past papers in `src/buddy/papers.ts` (keep in step with js/buddy.js). `src/engine/runCase.ts` is the shared run-with-time-limit helper. `Markdown.tsx` now does headings, lists, tables and links (no regex lookbehind: older Hermes). `nav/pendingLine.ts` `goToCode()` returns to the Code tab without opening a second copy of the tabs. Photo/PDF questions were added 2026-12-06 (see above).
- 2026-12-05: `src/app/files.tsx` (the shared virtual disk), `src/app/javascript.tsx` (engine `compile`), Share program via `src/lib/shareLink.ts` (website `#p=u…` link format, tested in test-editor.js).
- 2026-12-05: Tests screen `src/app/tests.tsx` (Run all, Generate, Add; verdicts and diff), tests stored on each program (`Program.tests`, `src/tests/types.ts`), examples bring their tests. Generated tests use the bridge's `spec`/`gin` and `analyze` (with the probe run's `counts`). A run is stopped after 6 s and counts as Time limit. All passing (3+ tests) earns the badge.
- 2026-12-05: Debugger and trace table: `src/debug/` (`DebugPanel` Variables/Trace/Disk, `DebugBar`, `types.ts` state), a 4th `debug` view on the Code tab, breakpoints per program (tap the gutter; `CodeEditor` props `breakpoints`, `onToggleBreakpoint`, `debugLine`, handle `revealLine`). `runnerScript.ts` ports the website's debug worker (`dbg`/`dbg-cmd` messages), plus `compile` and `analyze` requests and generated-test inputs (`spec`, `gin`) for the Tests tab. Steps count for the Tracer badge.

- 2026-12-05: Badges (`src/state/ProgressProvider.tsx`, `src/app/badges.tsx`, `BadgeBanner.tsx`), list generated from js/app.js; same `user_progress` data shape as the website. Rare themes locked until earned.

- 2026-12-05: `PasswordInput` (show/hide eye) for every password field; use it for any new one.

- 2026-12-05: Must-have audit before the batched build: DATA-SAFETY.md (Buddy, in-app accounts), listing.md, store screenshots 07-buddy and 08-themes, tour text.

- 2026-12-05: Keyboard handling: `src/lib/useKeyboardPad.ts` replaces KeyboardAvoidingView on every typing screen
  (edge-to-edge Android got it wrong). CodeEditor scrolls to the caret when the keyboard shrinks it.

- 2026-12-05: In-app sign-up (`src/app/signup.tsx`, `signUp` in AuthProvider, countries generated from
  js/classroom.js) and Forgot password (`resetPassword`). Email links still open the website (confirm / new password).

- 2026-12-05: All 16 website themes in the app (generated from js/themes.js into `src/engine/generated/themes.ts`,
  turned into palettes with an automatic WCAG AA fix in `src/theme/colors.ts`, tested in `test:editor`), picker in
  `ThemePicker.tsx`. New Buddy tab (`src/app/(tabs)/buddy.tsx`, `src/buddy/`): the theme's character from js/buddy.js
  (`generated/personas.ts`) answers through the website's `/api/buddy` with the open code and last run error.

- 2026-12-05: Android showed no syntax colours (coloured layer was under the TextInput). It is now on top with pointerEvents none. New program button on the Code header and Programs list.

- 2026-12-05: Launch must-haves: privacy policy + Data safety answers, account deletion (app, web, migration 004),
  undo/redo, syntax colours + line numbers, Sentry crash reporting + crash screen, welcome tour, expo-updates,
  accessibility pass, Android Back, output batching, new adaptive icon, store listing assets, web test build + e2e
  script, docs (UPDATES, MONITORING, ACCESSIBILITY, TESTING, DATA-SAFETY, MONETIZATION).
- 2026-12-04: Created the app: Expo SDK 58, WebView engine bridge, Code/Examples/Programs/Account tabs, syntax guide,
  Supabase sign-in, EAS config, CI, docs.
