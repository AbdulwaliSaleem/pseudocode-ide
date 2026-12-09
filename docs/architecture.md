# Architecture

How the pieces fit together. Keep this file in step with the code (see "Keeping the docs current" in
[AGENTS.md](../AGENTS.md)).

## The big picture

```
Browser (static files from Vercel)                         Vercel functions            Services
─────────────────────────────────                          ────────────────            ────────
index.html
 ├─ js/engine.js     compiler + runtime (also in a Worker)
 ├─ js/examples.js   example programs, syntax guide
 ├─ js/themes.js     theme palettes + textures
 ├─ js/flowchart.js  program → flowchart SVG
 ├─ js/buddy.js      buddy character ───── fetch ─────────▶ api/buddy.js ─────────────▶ Google Gemini
 ├─ js/classroom.js  accounts + classes ── fetch ─────────▶ api/config.js (public cfg)
 │                         └────────── supabase-js (CDN) ───────────────────────────────▶ Supabase (auth + Postgres)
 └─ js/app.js        the IDE; wires everything together
Monaco editor: loaded from jsDelivr with its AMD loader (falls back to a <textarea> offline)
```

There is no build step. Every file in the repo is served as it is. The scripts are plain (not modules) and talk
through a few globals.

## Script load order (index.html)

1. `js/engine.js` defines `PseudoEngine()` (also `module.exports` in Node).
2. `js/examples.js` sets `window.PSEUDO_EXAMPLES` and `window.PSEUDO_REFERENCE`.
3. `js/themes.js` sets `window.PSEUDO_THEMES`.
4. `js/flowchart.js` sets `window.Flowchart = { build, exprText }`.
5. `js/buddy.js` sets `window.Buddy`.
6. `js/plan.js` sets `window.Plan` (free plan, ads, Pro; version 1.1, see [monetization.md](monetization.md)). Loaded before `js/buddy.js`.
6b. `js/classroom.js` sets `window.Classroom = { init, open, close, isOpen }`.
7. `js/app.js` is the IDE. It waits for Monaco's loader, then calls `start(monaco)`.
8. The Monaco loader comes from the CDN. An inline script after it boots the editor, or falls back to a textarea.

`app.js` calls the other modules' `init(host)` and passes a **host object** of callbacks. The modules call back into the
IDE only through that object, and never reach into `app.js` directly. To give a module a new ability, add a function to
its host object in `app.js`:

- `Buddy.init({...})` in `initBuddy()`. Used: `getCode, getLine, getProblems, getTheme, insertCode, revealLine, runTests,
  hasTests, generateTests, openPractice, openSolution, markPractice, openThemes, options, E` (the engine).
- `Classroom.init({...})` in `initClassroom()`. Used: `toast, closeMenus, slug, setTheme, themeIsLight, aiOn,
  currentTask, openTask, tabCode, runTests, markCode, openCode, handedIn, onUser, expectedFrom`. `expectedFrom(solution,
  tests)` runs a model answer on each test and returns `{ tests, checked }` with exact expected outputs (used by the
  New task form's Write it with AI).

### Init order inside `start()` (js/app.js, "start" section)

Editor and tabs → auto-arrow, shortcuts, touch editing → settings → resizers → examples, reference, files, tests
→ `loadFromHash()` (share links) → diagnostics → `initBuddy()` → `Dbg.init()` → `initFlowchart()` → `Exam.init()`
→ `Badges.init()` → `Split.init()` → `initClassroom()` → toolbar wiring.

`Badges` must be set up before `initClassroom()`, because signing in calls `Badges.switchUser()`.

## The engine (js/engine.js)

Everything is inside one function, `PseudoEngine()`. That way the whole engine can be turned into a string
(`Function.prototype.toString`) and started inside a **Web Worker**, so a runaway loop can be stopped at once by
ending the worker.

Pipeline: `tokenize` → `parse` (syntax tree) → `check` (types, declarations, warnings) → `compile` (JavaScript source
as a string) → run it with `createRuntime()` inside an `AsyncFunction` (async so `INPUT` can wait for the user).

Exports: `tokenize, parse, compile, createRuntime, describe, check, format, fmt, analyzeInputs, planTests,
makeProvider, BUILTINS, KEYWORDS, TYPES, PseudoError`.

- `describe(err, runtime)` turns any error into a plain-English message with a line number.
- `format()` re-indents code in the Cambridge style.
- `analyzeInputs` and `planTests` power **Generate tests**.
- In debug mode the compiled code calls `R.debug(line, snapshot)` before each line, which pauses the worker.

The runner in `app.js` (`workerMain` and `getWorkerURL`, "runner" section) builds the worker from the engine source.
It streams output back with `postMessage`, and asks the page for input when the program needs it.

## js/app.js sections

Search for the banner comment (`// ---- name`) to find each part:
settings · toasts · syntax colouring · editor setup · diagnostics · persistence · open tabs · markdown preview · files ·
tests · generated tests · console · runner · debugger (`Dbg`) · mobile view · reference · examples · menus ·
share / files · marking (`gradeAnswer`, `markPractice`) · classroom (`initClassroom`) · exam mode (`Exam`) · flowchart ·
resizing · badges (`Badges`) · themes · split view (`Split`) · settings UI · auto arrow · touch screens · shortcuts · start.

`createEditor(host, opts)` wraps Monaco and the textarea fallback behind one small interface
(`getValue/setValue/onChange/focus/raw/kind`).

## Browser storage

Everything is saved through `store.get/set`, which keeps JSON in `localStorage` with the prefix **`pide.`**:

| Key | What |
| --- | --- |
| `pide.settings` | Theme, font size (`fontSize` for laptops, `fontSizePhone` for phones), word wrap (`wordWrap` / `wrapPhone`), buddy options, `suggest` (code suggestions on or off), strict mode and so on |
| `pide.tabs`, `pide.activeTab` | Open editor tabs (name, code, preview flag) |
| `pide.code`, `pide.name` | Old single-file format, read once to migrate |
| `pide.input` | The Input box |
| `pide.files` | Virtual files for `OPENFILE` |
| `pide.tests` | Test cases |
| `pide.layout` | Panel sizes |
| `pide.split`, `pide.splitRatio` | Split view state |
| `pide.exam` | A running exam (it survives a reload) |
| `pide.lastTask` | Last practice question with its mark scheme (for **Mark my answer**) |
| `pide.classTask` | The classroom task being worked on (task bar) |
| `pide.progress` | Badge progress for a guest |
| `pide.progress:<user id>` | Badge progress copy for a signed-in account (the real copy is in Supabase `user_progress`) |
| `pide.buddyMet` | Whether the buddy has said hello |

`sessionStorage["pide.skipLogin"]` hides the login page for the rest of the visit after **Skip**.
Supabase keeps its own session under `sb-<project>-auth-token`.

## Server side (api/)

Both are Vercel Node functions (CommonJS `module.exports = handler`). `tools/serve.js` runs them locally the same way.

- **`api/config.js`**: `GET` returns `{ supabase: { url, anonKey } }` from the env vars, or `{ supabase: null }` when
  they are not set. With `null` the account features stay hidden.
- **`api/buddy.js`**:
  - `GET` returns `{ ai: true|false }`, which says whether a key is set.
  - `POST` with no `mode` returns a buddy chat answer, in the persona's `style`.
  - `mode: "practice"` writes a new practice question (`topic`, `size`, optional `exam`). An optional `brief` (≤ 500
    characters) is the teacher's own idea when a class task is written with AI.
  - `mode: "convert"` turns the student's own question (text, image or PDF, plus an optional official mark scheme)
    into a task: question, starter code, tests from a hidden model answer, and a mark scheme.
  - `mode: "mark"` marks code against a mark scheme and returns `{ score, outOf, points[], summary, improve[] }`.
  - `mode: "exam"` (teachers' Mark an exam) takes `{ questions, answers, scheme }`, each `{ text, files: [{ mime, data }] }`
    (≤ 10 files, ≤ 4 MB of base64 together; scheme optional). It uses `GEMINI_EXAM_MODEL` (default `gemini-flash-latest`)
    and returns `{ title, score, outOf, questions: [{ number, marks, awarded, answer, points[], comment }], summary,
    improve[], unclear[], scheme: "given"|"written" }`. Totals are recomputed on the server (`parseExam`).
  - Rate limit: 20 requests per IP every 10 minutes, kept in memory for each function instance.
  - `vercel.json` gives this function up to 300 seconds (the Hobby maximum with fluid compute). Only `mode: "exam"` uses
    that much: up to 190 s on `EXAM_MODEL`, then the rest on `MODEL` if the first failed. Failures are logged with the
    reason (`finishReason`, timeout, HTTP status) in the Vercel function logs.

## Accounts and classrooms (js/classroom.js)

- Storage keys `pide.whatsNew` (the What's new ID last shown) and `pide.seenNew` (features opened once, for the NEW
  labels, `data-new` on elements). `#whatsNewModal` is built by `WhatsNew.open()` in js/app.js; `window.PseudoNew`
  lets js/classroom.js read and clear NEW labels.
- `#manyModal` (index.html) is the "Close several tabs" checklist; `closedTabs` entries can be a `{ batch }` so Undo
  reopens all of them.
- Views in the classroom modal include `profile` (Edit profile, `renderProfile`), `exam` (teachers' Mark an exam,
  `renderExam`) and `classedit` (Class settings, `renderClassSettings`) and `person` (someone's public profile, `renderPerson`; any
  `data-person="<user id>"` button opens it and `ctx.personBack` is where Back goes). `ctx.edit` holds the task being edited, which
  makes `renderNew` save with an update instead of an insert. Profile pictures live in the Supabase storage bucket `avatars` at `<user id>/avatar.jpg` (migration 006).

- `config()` fetches `/api/config`. `client()` loads `@supabase/supabase-js@2` from jsDelivr with a dynamic `import()`
  the first time it is needed.
- The **login page** (`#loginGate`) is shown when there is no saved Supabase session and the visitor hasn't skipped.
  Its modes are `login`, `register`, `reset`, `newpass` and `check` (check your email). A sun/moon button switches
  between the Midnight and Daylight themes only.
- Logging in with a username calls the RPC `email_for_login(login, password)`, which returns the email only when the
  password is right. Then it calls `signInWithPassword`.
- The classroom modal (`#classModal`) has a teacher home, a class view, a new-task form, a results table and a
  student home. The task bar (`#taskBar`) shows the task a student is doing, with **Hand in**.
- `progressApi` and `notifyUser()` tell `Badges.switchUser(uid, api)` who is signed in, so each account has its own
  badges.
- Database details: [supabase.md](supabase.md).

## Phones (PWA and mobile/)

- An inline script in `<head>` sets `window.PSEUDO_PWA = { mobile }` (touch screen or ≤ 860 px) and only then adds the
  `<link rel="manifest">`. `js/pwa.js` loads after `js/app.js`, registers `sw.js` on phones only and owns the
  `[data-action="install"]` menu item (app.js ignores that action). It adds the class `pwa-standalone` to `<html>`
  when the site runs installed. Details: [PWA.md](PWA.md).
- Storage keys: `pide.pwaBannerDismissed` (the install banner was closed), `pide.onboarded` (the phone welcome tour
  was finished or skipped).
- `mobile/` is a separate Expo app that bundles a copy of `js/engine.js` and `js/examples.js` and runs the engine in a
  hidden WebView. See [mobile.md](mobile.md) and [mobile/AGENTS.md](../mobile/AGENTS.md).

## Legal pages

- `privacy.html` and `delete-account.html` are standalone pages with `css/legal.css`. They don't load `js/app.js`.
  `delete-account.html` gets the Supabase URL and anon key from `/api/config`, loads supabase-js from jsDelivr, and
  doesn't keep the session (`persistSession: false`).

## Assets

- `assets/brand/` holds the logo, the favicons and `og-image.png` (the link preview), plus the PWA icons
  `icon-maskable-192/512.png` (solid background for Android masks) and `apple-touch-icon.png`.
- Fonts and Monaco come from CDNs.
- Theme textures are drawn with inline SVG noise in CSS, so the themes need no image files.

## Performance rules (phones especially)

Phones were slow, so these are deliberate. Don't undo them without measuring on a real phone.

- **Textures are bitmaps.** `textureCss()` builds each theme texture as an SVG tile. The feTurbulence noise in those
  tiles is very slow to repaint, and the panel texture sits behind the editor. So `rasterTile()` draws each tile once
  into a canvas and uses a `blob:` URL instead. `applyTextures()` sets `--tex-page` and `--tex-panel` again when the
  bitmaps are ready.
- **Supabase loads only when needed.** Guests never download supabase-js (about 250 KB). It loads at start-up only
  when a saved session exists; otherwise it loads on the first focus inside the login page, or when Classroom is
  opened (`client()` in `js/classroom.js`).
- **Monaco is preloaded.** `<link rel="preload" as="script">` tags in `index.html` start the editor download (3.7 MB
  once unpacked, the biggest file) alongside the page's own scripts. If you change the Monaco version, change it in
  **both** the preload tags and the loader script. **Never preload `editor.main.css`.** Monaco's loader skips loading
  its stylesheet when any `<link>` with that address exists, so a preload left the editor with no CSS: a visible
  input box, a cursor in the wrong place, and hidden line numbers (the 2026-12-05 phone bug).
- **No looping animations on phones.** The buddy's idle animations and the modal backdrop blur are off at 860px wide
  and below (CSS at the end of `style.css`).
- **A lighter editor on phones.** `applySettings()` turns off smooth scrolling, caret animation, and occurrence and
  selection highlights when `phone()` is true.
- The service worker (`sw.js`, phones only) caches the versioned CDN files (Monaco, fonts) cache-first, so a repeat
  visit doesn't download Monaco again. See [PWA.md](PWA.md).

## Monetization (version 1.1, off by default)

- `js/plan.js` (`window.Plan`), `api/_lib/billing.js`, `api/ad-reward.js`, `api/billing-webhook.js`,
  `api/_lib/providers/{revenuecat,paddle}.js`, `tools/dev/billing-mock.js`, `tests/billing.test.js`. Files and folders
  in `api/` that start with `_` are helpers, not routes (Vercel and `tools/serve.js` both skip them).
- `Classroom` also exports `client()`, `user()`, `profile()` and `signIn()` for `js/plan.js`. `initPlan()` in `js/app.js`
  runs after `initClassroom()`.
- `/api/config` also returns `monetization: { enabled, mock, webAds, paddle }`.
- Details: [monetization.md](monetization.md).
