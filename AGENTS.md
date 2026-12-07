# AGENTS.md: start here

This file is for AI coding agents (Claude, Codex, Cursor, Copilot and others) and for people who pick up this
project later. Read all of it before you change anything. It is short on purpose. The details live in [`docs/`](docs/).

## What this project is

**PseudoIDE**: a browser IDE and compiler for **Cambridge O Level Computer Science (2210)** and **Cambridge IGCSE
Computer Science (0478)** pseudocode. Both courses use the same pseudocode guide, so always name both in any wording
shown to users.

- Live site: https://pseudocodecompiler.vercel.app (Vercel; pushing to `main` deploys it). Note: `pseudocode-ide.vercel.app` belongs to someone else.
- Repo: https://github.com/AbdulwaliSaleem/pseudocode-ide (private).
- Owner: Abdulwali (GitHub `AbdulwaliSaleem`).

## Rules from the owner (follow these every time)

1. **The owner is the only author of every commit.** Never add a `Co-Authored-By:` trailer or any other co-author or
   "generated with" line to commit messages in this repo, even if your tool suggests it.
2. **Commit and push to `main` after each finished piece of work**, with a plain-English commit message that says what
   changed for the user. Run the tests first (see below).
3. **Secrets never go in the repo or in client code.** The Gemini key lives only in the Vercel env var `GEMINI_API_KEY`.
   Never ask the owner to paste a key into chat.
4. **Never re-run `supabase/schema.sql` against the live database.** The live project has extra security hardening that is
   not in that file (policy helpers moved into a private schema). Database changes go in a new numbered migration in
   `supabase/migrations/`, written so it is safe to run twice. See [docs/supabase.md](docs/supabase.md).
5. **Keep the docs current** (next section). A change is not finished until the docs match it.
6. Ask before making the repo public.

## Keeping the docs current (required for every change)

Future agents will only know what is written down. So with every change, in the same commit:

- **New or changed feature**: update [docs/features.md](docs/features.md) (what it does, and which files and functions
  do it) and the feature list in [README.md](README.md).
- **New file, module, global, storage key, API route or init step**: update [docs/architecture.md](docs/architecture.md).
- **Database change**: add a migration and update [docs/supabase.md](docs/supabase.md).
- **New env var, deploy step or service**: update [docs/deploy.md](docs/deploy.md).
- **New way to run, test or fake something locally**: update [docs/development.md](docs/development.md).
- **A decision the owner made, a rejected idea, or a known problem**: add it to [docs/decisions.md](docs/decisions.md).
- **Always**: add a dated line at the top of [docs/changelog.md](docs/changelog.md).
- **A new rule from the owner**: add it to the rules list above.

If you find a doc that is wrong, fix it in the same commit as your work. Keep this file short: put detail in `docs/`
and link to it.

## Quick start

```bash
npm test                                # engine tests (node tests/run.js), must print "0 failed"
node tools/serve.js 5791                # local server at http://localhost:5791 (no build step)
node tools/serve.js 5791 --mock-ai      # same, with fake Gemini answers (no key needed)
# then open http://localhost:5791/?mock=supabase for a fake in-memory Supabase (accounts, classes)
```

There is **no build step and no bundler**. The site is plain HTML, CSS and JavaScript served as static files, plus
two Vercel serverless functions in `api/`. Monaco (the editor) loads from the jsDelivr CDN with its AMD loader. The
Supabase client is loaded with a dynamic `import()` from jsDelivr only when it is needed.

## Map of the code

| Path | What it is |
| --- | --- |
| `index.html` | The whole page layout, all modals and the script tags (load order matters) |
| `css/style.css` | All styles, the theme variables, the mobile layout |
| `js/engine.js` | The compiler: tokenizer → parser → type checks → JavaScript → runtime. Self-contained, runs in a Web Worker and in Node |
| `js/app.js` | The IDE: editor, tabs, runner, tests, debugger, exam mode, badges, themes, split view, settings, shortcuts |
| `js/buddy.js` | The compiler buddy character (one per theme): hints, answers, practice questions, marking |
| `js/classroom.js` | Accounts, login page, teacher and student classrooms, hand-ins (Supabase) |
| `js/themes.js` | Theme palettes and textures (`window.PSEUDO_THEMES`) |
| `js/examples.js` | Example programs and the syntax guide (`window.PSEUDO_EXAMPLES`, `PSEUDO_REFERENCE`) |
| `js/flowchart.js` | Turns a program into a flowchart SVG (`window.Flowchart`) |
| `api/buddy.js` | Vercel function: AI answers, practice questions, marking, through Google Gemini |
| `api/config.js` | Vercel function: gives the browser the public Supabase URL and anon key |
| `supabase/` | Database schema and numbered migrations |
| `tests/run.js` | Engine test suite (Node) |
| `tools/serve.js` | Local server that also runs the `api/` functions |
| `tools/dev/` | Local-only fakes for Gemini and Supabase |
| `manifest.webmanifest`, `sw.js`, `js/pwa.js`, `css/pwa.css` | Installable phone app (PWA, phones only): [docs/PWA.md](docs/PWA.md) |
| `mobile/` | Android and iPhone app (Expo / React Native). Has its own [mobile/AGENTS.md](mobile/AGENTS.md) |
| `.github/workflows/mobile.yml` | CI for `mobile/`, including a check that its engine copy matches `js/engine.js` |
| `.github/workflows/android-apk.yml` | Builds a sideloadable test APK of `mobile/` on GitHub (no Expo account needed) |
| `.github/workflows/android-release.yml` | Builds the unsigned Google Play release bundle (`.aab`) onto the `release-build` branch, to sign with the upload key |
| `docs/` | Everything else you need to know |

Read next: [docs/architecture.md](docs/architecture.md), then [docs/features.md](docs/features.md).

**Changed `js/engine.js`, `js/examples.js`, `js/themes.js`, the PERSONAS in `js/buddy.js`, the badge LIST in `js/app.js` or COUNTRIES in `js/classroom.js`?** Also run `cd mobile && npm run sync-engine` and commit the result, so the
phone app gets the same compiler ([docs/mobile.md](docs/mobile.md)).

## How to work in this repo

- Read the code around a change before editing. `js/app.js` is large (about 3,000 lines) and split into sections with
  `// ----- name` banner comments; search for the banner to find a feature.
- Match the existing style: no frameworks, no build tools, small helper functions, `$`/`$$` for queries,
  `store.get/set` for `localStorage` (keys are prefixed `pide.`), `toast()` for messages, `esc()` for any text put into HTML.
- Wording shown to users is plain, friendly English for school students. Name both 2210 and 0478 where a course is named.
- Check every change in a real browser (desktop and a phone-sized window) as well as with `npm test`.
  See [docs/development.md](docs/development.md) for how to test accounts and AI features locally.
- After pushing, check the live site has the change (Vercel deploys `main` in about a minute).
