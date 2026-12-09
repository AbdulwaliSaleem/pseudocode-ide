# Features and where they live

Each feature has a short description of what the user sees, then the code that does it. The user-facing list is in
[README.md](../README.md). Keep both in step.

## Writing and running code

| Feature | What it does | Code |
| --- | --- | --- |
| Compiler | Tokenise, parse, type-check, compile to JS, run in a Web Worker | `js/engine.js`; runner in `app.js` "runner" (`run`, `workerMain`, `onDone`, `stop`) |
| Live problems | Errors underlined as you type | `app.js` "diagnostics" (`runDiagnostics`, uses `E.check`) |
| Friendly errors | Plain-English messages with line numbers and call traces | `engine.js` `describe`, `PseudoError`; `app.js` `showError` |
| Interactive input | Type into the console when `INPUT` runs and the Input box is empty | `app.js` "console" and `ask()` |
| Virtual files | Files tab for `OPENFILE/READFILE/WRITEFILE` | `app.js` "files" |
| Format | Re-indent in the Cambridge style | `engine.js` `format`; `app.js` `formatCode` |
| View JS | Shows the compiled JavaScript | `app.js` `viewJs`, `#jsModal` |
| Paste from PDFs | Fixes look-alike arrows and strings wrapped onto two lines | `app.js` "auto arrow" |
| `<-` to `←` | Turns `<-` into `←` as you type | `app.js` `initAutoArrow` |
| Editor tabs | Many programs, rename, close, undo close, saved | `app.js` "open tabs" |
| Markdown notes | `.md` tabs with a preview (Ctrl+Shift+V) | `app.js` "markdown preview" (`renderMarkdown`) |
| Share links | The code goes in the URL hash | `app.js` `share`, `loadFromHash` |
| Examples and syntax guide | 12 examples, insertable snippets | `js/examples.js`; `app.js` "examples", "reference" |
| Code suggestions switch | Autocomplete, snippets and hover help on or off; always off in exam mode | `app.js` `suggestOn`, `suggestOptions`, `applySuggest`; setting `suggest` |
| Shortcuts | Ctrl+Enter run, Ctrl+\ split, Alt+N new tab, Alt+W close tab (Ctrl+N/W only where the browser allows), F8–F11 debugger | `app.js` `initShortcuts` |
| Phone layout | One panel at a time with a bottom nav. The top bar is icon-only below 520px, so it fits down to 320px with Run always visible. Code wraps, with a slimmer gutter. Tap targets are about 40px. The buddy sits at the right end of the bottom nav, so it never covers code. Toasts sit full width above the nav | `app.js` "mobile view", `applySettings` (`phone()`, `fontKey`, `wrapOn`); CSS "phones: final pass" at the end of `style.css` |
| Phone editing | Code is read-only until a double-tap (or the **Edit** pill), which opens the keyboard. It locks again when the editor loses focus **or when the keyboard is closed** (found by watching `visualViewport` height), so a single tap never opens the keyboard | `app.js` `initTouchEditing` |
| Phone font size and wrap | Kept apart from the laptop settings (`fontSizePhone` default 14, `wrapPhone` default on). The Settings font stepper and Word wrap switch change the phone values when used on a phone | `app.js` `applySettings`, `initSettingsUI` |

- **Close several tabs at once** (File → Close several tabs…, `openCloseMany` / `closeTabs` in js/app.js): a checklist
  of the open tabs with Select all; closing asks first, and Undo in the toast brings the whole batch back.
- **Phone app: new program or note** (`mobile/src/components/NewProgramSheet.tsx`): + on the Code tab and the
  Programs tab opens a sheet: Pseudocode program or Markdown note (`notes.md`). App only, by the owner's choice.
- **Phone app: delete several programs** (`mobile/src/app/(tabs)/programs.tsx`, `removeMany` in ProgramsProvider):
  the tick button in the header or a long press turns on select mode; tick programs or Select all, then Delete
  (with a confirmation). Deleted programs are also removed from the account backup.

- **Report** (phone app, `mobile/src/components/ReportButton.tsx`): under AI answers, AI questions and marking, exam
  marking, and other people's pictures and bios in Classes (classes show pictures and bios). Saved in `feedback` with
  a `[Report: …]` prefix for the owner; how to act on them is in `mobile/docs/STORE-RELEASE.md`.
- **What's new and NEW labels** (website `WhatsNew` / `isNew` / `seenNew` in js/app.js; app `src/lib/whatsNew.ts`,
  `src/components/WhatsNew.tsx`): a one-time list of new features with "Show me" buttons, for returning users only
  (new users get the tour, which marks it as seen). Reopen it from File → What's new / Account → What's new. Small NEW
  labels sit on new entry points until the feature is opened once. **When you ship a new user-facing feature, add it
  to both lists, change the ID, and give its entry point a NEW label.**
- **Welcome tours**: website (phones only, js/pwa.js `initTour`) and app (`WelcomeTour.tsx`), 7 pages: the basics,
  then programs and notes, flowchart / debugger / tests / practice, and the account (profile, classes, Mark an exam).

## Tests

| Feature | Code |
| --- | --- |
| Tests tab with Codeforces-style verdicts (Accepted, Wrong answer, Runtime error, Time limit) | `app.js` "tests" (`renderTests`, `testCard`, `runAllTests`, `runCase`) |
| Generate tests from the code, marked **Needs review** until approved | `engine.js` `analyzeInputs`, `planTests`, `makeProvider`; `app.js` "generated tests" (`genCase`, `generateTests`) |
| Rainfall example's 10 tests as files | `tests/cases/rainfall/`, `tools/export-tests.js` |

## Learning tools

| Feature | What it does | Code |
| --- | --- | --- |
| Debugger and trace table | Breakpoints, step, step over or out, run to cursor; variables, array boxes, a Paper 2 style trace table, and the files on "disk" | `app.js` `Dbg` (the "debugger" section); the worker's `snapVars` |
| Flowchart | Cambridge symbols, one chart per routine, click a shape to go to its line, export SVG or PNG | `js/flowchart.js` (`Flowchart.build`); `app.js` "flowchart" |
| Exam mode | Timed AI question (short 6 marks / 12 min, long 15 marks / 30 min), hidden tests, AI marking, result tab | `app.js` `Exam`; `api/buddy.js` modes `practice`, `mark` |
| Marking | Shared marker for exams, practice and classroom hand-ins; writes a `<name>-marked.md` tab | `app.js` "marking" (`gradeAnswer`, `markPractice`) |
| Badges and rare themes | 14 badges; Aurora, Retro Terminal and Royal Gold themes unlock with badges | `app.js` `Badges` (`LIST`, `bump`, `unlocked`, `switchUser`); rare themes in `js/themes.js` (`rare: true, unlock: <badge id>`) |

## Compiler buddy (js/buddy.js)

- One character per theme (`PERSONAS`), for example Nyx the owl (Midnight), Lumi the jellyfish (Aurora),
  Floppy (Retro Terminal) and Aurum the dragon (Royal Gold). Each has a `style` that `api/buddy.js` turns into a
  speaking style (`STYLES`).
- Without AI it uses built-in rules: error explanations, `codeHints`, and answers from the syntax guide.
- With AI (Gemini through `api/buddy.js`) it answers typed questions, explains errors and gives hints.
- **Past papers**: `pastPapers()` builds links to PapaCambridge and Cambridge. It never copies papers.
- **Practice question** (AI) and **Use my question** (paste, photo or PDF, plus an optional official mark scheme)
  open a question tab, a starter tab and tests. Expected outputs come from running a hidden model answer.
- **Mark my answer**: `markMine` calls `host.markPractice(lastTask)`.
- Badge events show a chip that opens the themes.

## Themes (js/themes.js, app.js "themes")

- There are 13 normal themes. Midnight is the default dark theme (`THEMES[0]`) and Daylight is the normal light theme.
- The 3 rare themes stay locked until their badge is earned. `currentTheme()` falls back to Midnight if the saved
  theme is locked.
- Each theme has `ui` colours, `syntax` colours, `mode` (`dark` or `light`) and an optional texture.
  `applyTheme()` sets the CSS variables and the Monaco theme.

## Split view (app.js `Split`)

The second editor sits beside the main one, and its controls are in the main tab bar (`#splitHead`). Pick a tab, swap
the two sides, or drag the gutter. Run, Debug and Tests always use the main tab. Starting a classroom task opens its
question in the split.

## Accounts and classrooms (js/classroom.js)

- **Login page** on first visit: sign in with an email or username, forgot password, a registration form (first and
  last name, username, email, country, Student or Teacher), **Skip**, and a light/dark switch.
- **Teachers** create classes (with a join code) and set tasks: the question from the open Markdown tab, starter code,
  the current tests and an optional mark scheme. They see a results table and can open each student's answer.
- **Class settings** (teachers; web `renderClassSettings` / view `classedit`, app `ClassSettings` in
  `mobile/src/app/classes.tsx`; migration 007): rename the class, add a description students see under the class name,
  make a new join code (`new_join_code()`; the old one stops working), archive or unarchive it (archived classes are
  folded under "Archived classes" for the teacher, hidden from students, and `join_class()` refuses them), and delete it.
- **Profiles of other people** (web view `person` / `renderPerson`, app `mobile/src/app/person.tsx`): tap a name in a
  task's results, a class's student list, a student's teacher, or a student's **Classmates** list (folded under each
  class; `class_people()`). Shows the picture, name, @username, teacher or student, bio and the classes you share
  (`public_profile()`), never the email, with a Report link. Only people you share a class with (migration 007).
- **Edit a task after setting it** (results screen → Edit task; web `renderNew` with `ctx.edit`, app `NewTask` with
  `edit`): title, question, starter code, mark scheme and due date. The tests stay as they were. **Copy to another
  class** (results screen) sets the same task, tests and due date for another open class.
- **Write it with AI** (teachers, top of the New task form; `renderNew` + the `#clAiGo` handler in js/classroom.js, app
  `NewTask` in `mobile/src/app/classes.tsx`): pick a topic and a size (the same list as practice questions) and
  optionally type an idea ("a school canteen"). `api/buddy.js` mode `practice` writes the task, with the idea passed as
  `brief`. The model answer is run on each test to set the exact expected output (website: host `expectedFrom` in
  js/app.js; app: `runCase`), then the title, question, starter code and mark scheme fill the form for the teacher to
  edit. The buddy's tests are used instead of the open program's, and the model answer shows only to the teacher.
- **Students** join with a code, press **Start** on a task (the question opens in the split view), and **Hand in**.
  The code is run on the tests and marked by the AI when there is a mark scheme, then saved in `submissions`.
- **Edit profile** (footer → Edit profile, `renderProfile`; app `mobile/src/app/profile.tsx` + `src/lib/profile.ts`):
  picture (centre-cropped 256 px JPEG at `avatars/<user id>/avatar.jpg`, public bucket), first and last name, username
  (through `set_my_username()`), and a bio of up to 200 characters. Both sides edit the same `profiles` row. The picture
  shows on the account button (`avatarHtml`) and the app's Account card (`ProfileAvatar`).
- **Mark an exam** (teachers; `renderExam` / `examResultHtml`, app `mobile/src/app/mark-exam.tsx`, entry on the
  teacher's class list): exam questions, one student's answers and an optional mark scheme, each typed and/or as photos
  and PDFs (at most 10 files, about 3 MB together; photos are shrunk to 1600 px). `api/buddy.js` mode `exam` marks
  every part: against the teacher's scheme if given, otherwise it writes Cambridge-style points first (like practice
  marking). The server recomputes totals so no part gets more than its marks, and lists parts it couldn't read under
  "Check these by hand". Nothing is stored; the report can be copied, printed or shared.
- **Per-account progress**: badges are saved in Supabase `user_progress`, so a new account starts from zero.
- Database: [supabase.md](supabase.md).

## Phones: PWA and the store app

Overview: [mobile.md](mobile.md).

- **Installable website (PWA), phones only**: `manifest.webmanifest`, `sw.js`, `js/pwa.js`, `css/pwa.css`. File →
  **Install app** on Android, Share-sheet steps on iPhone, a one-time install banner, works offline. Desktop browsers
  never get the manifest, so they never offer to install. Details: [PWA.md](PWA.md).
- **Welcome tour on phones (website)**: `initTour()` in `js/pwa.js`, styles at the end of `css/pwa.css`. Four pages,
  shown once after the login page closes, then `pide.onboarded` is set. Add `?notour` to the URL to skip it in tests.
  Keep its wording in step with the store app's `mobile/src/components/WelcomeTour.tsx`.
- **Android and iPhone app** (`mobile/`, Expo / React Native): Code / Input / Output editor with a key row for ← and
  keywords, live errors, Format, Run/Stop, interactive INPUT, examples, syntax guide with Insert, programs saved on the
  phone, sign-in with the website account, theme and settings. It runs `js/engine.js` itself (copied in by
  `mobile/scripts/sync-engine.js`). Details: [mobile/AGENTS.md](../mobile/AGENTS.md).
  Also: undo/redo (`mobile/src/editor/history.ts`), syntax colours and line numbers (`mobile/src/editor/highlight.ts`,
  `mobile/src/components/CodeEditor.tsx`), welcome tour (`WelcomeTour.tsx`), crash screen and Sentry
  (`CrashScreen.tsx`, `mobile/src/lib/monitoring.ts`), over-the-air updates (`mobile/docs/UPDATES.md`), and
  "Delete my account" on the Account tab. Sign-up (`mobile/src/app/signup.tsx`) and Forgot password are in the app;
  the confirmation and reset emails still open the website. All website themes (`mobile/src/theme/colors.ts` THEMES, picker
  `ThemePicker.tsx`) and a Buddy tab (`mobile/src/app/(tabs)/buddy.tsx`) that asks `/api/buddy`, with the theme's
  character. Theme colours and buddy characters are copied from `js/themes.js` and `js/buddy.js` by
  `mobile/scripts/sync-engine.js`, so run `npm run sync-engine` in `mobile/` after changing either.
  Debugger and trace table (⋯ → Debug and trace table; `mobile/src/debug/`, Debug view on the Code tab, breakpoints by
  tapping a line number), driven by the same debug protocol as the website's worker (`mobile/src/engine/runnerScript.ts`).
  Tests (⋯ → Tests; `mobile/src/app/tests.tsx`, tests saved on each program) with the same verdicts and generated tests as the website.
  Files (`mobile/src/app/files.tsx`), View JavaScript (`javascript.tsx`) and Share program (`mobile/src/lib/shareLink.ts`, the
  website's `#p=` link format, so it opens on the website).
  Buddy extras (`mobile/src/practice/`, `mobile/src/app/practice.tsx`, `question.tsx`, `mobile/src/buddy/papers.ts`): practice
  questions, Use my question (pasted text, a photo or a PDF), Mark my answer, past paper links.
  Exam mode (`mobile/src/exam/`, `mobile/src/app/exam.tsx`): timed question, countdown bar, hidden tests, marking on submit.
  Classes (`mobile/src/classes/`, `mobile/src/app/classes.tsx`): join, tasks and hand-in for students; classes, tasks and results for teachers.
  Markdown notes: programs named `.md` get Write/Preview on the Code tab.
  Programs backed up to the account when signed in (`mobile/src/state/ProgramBackup.tsx`, `mobile/src/lib/programMerge.ts`,
  Supabase `user_programs`).
  Anonymous usage counts (`mobile/src/lib/analytics.ts` `track()`, Supabase `app_events`; called from ProgressProvider
  `run`/`bump`, the buddy and Share; Settings → Share anonymous usage counts).
  Reminders (`mobile/src/lib/reminders.ts`, local notifications with expo-notifications; scheduled from Settings and
  the student's My classes; taps handled by `useNotificationTaps.ts`).
  Tablet layout (Code tab: `wide` = width ≥ 760 shows code and a side pane together; `READABLE` in `mobile/src/components/ui.tsx`
  caps forms and lists at 760 wide).
  Urdu translation (`mobile/src/i18n/`: `useT()`/`tr()`, strings keyed by their English, Urdu in `ur.ts`; Settings → Language,
  `settings.language`; `test:editor` fails if a wrapped string has no Urdu).
  Report a problem (`mobile/src/app/report.tsx`, `mobile/src/lib/feedback.ts`, saved to the `feedback` table) and Rate the app
  (in-app review sheet) on the Account tab. The buddy is drawn per theme (`mobile/src/buddy/BuddyAvatar.tsx`, SVGs generated from
  `js/buddy.js` AVATARS into `mobile/src/engine/generated/avatars.ts`). Not in the app (on purpose): split view and keyboard shortcuts.

## Privacy and account deletion

- **Privacy policy**: `privacy.html` (styles in `css/legal.css`). Linked from the app's Account tab and the Play listing.
  Change it whenever the app starts collecting something new, and update `mobile/docs/DATA-SAFETY.md` with it.
- **Delete account on the web**: `delete-account.html`. Sign in with email or username, type DELETE, and it calls the
  `delete_my_account` RPC. Google Play needs this web link as well as the in-app button.

## Free plan, ads and PseudoIDE Pro (version 1.1, off by default)

Limits per feature, rewarded ads that unlock one more use, and a Pro subscription (Google Play in the app, Paddle on
the website). Files: `js/plan.js`, `api/buddy.js`, `api/ad-reward.js`, `api/billing-webhook.js`, migration 008.
Full rules and how each is enforced: [monetization.md](monetization.md).
