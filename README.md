<p align="center"><img src="assets/brand/logo-on-dark.png" alt="PseudoIDE" width="520"></p>

# PseudoIDE

**Try it live: [pseudocodecompiler.vercel.app](https://pseudocodecompiler.vercel.app)**

A browser IDE that compiles and runs **Cambridge O Level Computer Science (2210)** and **Cambridge IGCSE Computer Science (0478)** pseudocode.
Both syllabuses use the same pseudocode guide, so everything here works for either one.
Write code on the left, give the program its input on the right, and see the output underneath,
in the same layout as the USACO IDE.

## Features

- **Real compiler.** Pseudocode is tokenised, parsed into a syntax tree, type-checked and compiled to
  JavaScript (you can view the generated code), then run in a Web Worker so a stuck loop never freezes the page.
- **Full 2210 / 0478 syntax.** `DECLARE`, `CONSTANT`, `←` / `<-` assignment, `INPUT` / `OUTPUT`, `IF … THEN … ELSE … ENDIF`,
  `CASE OF … OTHERWISE … ENDCASE` (with `TO` ranges), `FOR … TO … STEP … NEXT`, `WHILE … DO … ENDWHILE`,
  `REPEAT … UNTIL`, 1D and 2D `ARRAY`s, `PROCEDURE` / `FUNCTION` with `BYVAL` / `BYREF` parameters and recursion,
  `DIV` / `MOD`, `AND` / `OR` / `NOT`, `&` string joining and file handling
  (`OPENFILE … FOR READ/WRITE/APPEND`, `READFILE`, `WRITEFILE`, `CLOSEFILE`, `EOF`).
- **Built-in functions.** `LENGTH`, `LCASE`, `UCASE`, `SUBSTRING`, `ROUND`, `RANDOM`, `INT`, plus the A Level extras
  `LEFT`, `RIGHT`, `MID`, `TO_UPPER`, `TO_LOWER`, `NUM_TO_STR`, `STR_TO_NUM`, `IS_NUM`, `ASC`, `CHR`, `RAND`.
- **Student-friendly errors.** Every error names the line and explains the problem in plain English
  ("Index 6 is out of range for array A[1:5]", "Did you mean 'Total'?", "Keywords must be written in capitals").
  Runtime errors inside functions show the call trace. Problems are underlined live as you type.
- **Typed variables.** Values are checked against their declared types (`INTEGER`, `REAL`, `CHAR`, `STRING`, `BOOLEAN`),
  and `INPUT` converts what is typed to the right type. Optional *strict mode* requires every variable to be declared.
- **Interactive input.** Pre-fill the Input box (one value per line), or leave it empty and type answers straight into
  the console when the program asks.
- **Codeforces-style tests.** A Tests tab holds test cases (input plus exact expected output). *Run all tests*
  gives each one a verdict (Accepted, Wrong answer, Runtime error, Time limit exceeded) and shows the first line that
  differs. The *Rainfall statistics* example comes with 10 tests, also saved as `.in` / `.out` files in `tests/cases/`.
- **Generated tests.** *Generate tests* reads your program and makes test inputs from it: it follows your `INPUT`
  statements and declared types (including inputs inside loops), tries the values on each side of every number your code
  compares against, types an invalid value first into validation loops, stops sentinel loops, and adds typical,
  all-zero and repeated-value data. Crashes and endless loops are flagged straight away. Each new test's expected output is
  what your program prints now, marked **Needs review**: check it and press **Looks right** to lock it in (or correct it),
  and from then on any change that breaks it shows *Wrong answer*. Programs that use `RANDOM` are skipped.
- **Pasting from PDFs.** Arrows copied from past papers (Symbol-font and other look-alike characters) are turned into `←`,
  and strings that a PDF wrapped onto two lines are joined back together.
- **Tabs.** Open as many programs as you like, each in its own tab with its own undo history. Close a tab with its
  **×** (or Alt+W, or a middle-click), undo a close from the toast, double-click a tab to rename it, and press **+** for a new one.
  Examples and opened files go into new tabs, and all tabs are saved in the browser.
- **Markdown notes.** Name a tab `something.md` and press **Ctrl+Shift+V** (or the Preview button) to see it formatted,
  with headings, lists, task lists, tables, quotes, links and syntax-coloured code blocks.
- **Virtual files.** A Files tab holds text files that programs can read and write; create, edit, upload and download them.
- **Themes and textures.** Thirteen original themes (Midnight, Marble, Emerald Board, Walnut, Ocean Depths, Neon Arcade,
  Glacier, Ember, High Contrast, Daylight, Sakura, Parchment and Mint) restyle the whole IDE and the code colours. Most
  have a texture (marble veins, wood grain, paper, frost, scanlines…) drawn in the browser with SVG noise, so no images
  are downloaded. Pick one from the palette button; the choice is saved in the browser.
- **Compiler buddy.** A small character in the corner that changes with the theme: Nyx the owl, Castell the marble rook,
  Hazel the fox, BYTE-7 the robot and nine more, each with its own look and way of talking. It reacts to errors, fixes
  and test results, explains errors in plain words, gives hints (unclosed blocks, `=` instead of `←`, totals with no
  starting value, WHILE loops that never stop) and answers common pseudocode questions with snippets you can insert.
  Turn it off, or stop it popping up, in Settings.
- **AI answers (optional).** If the site has a Google Gemini key, the buddy answers typed questions, "Explain my error"
  and "Give me a hint" with Gemini, staying in character and looking at your code and last error. The key stays on the
  server (`api/buddy.js`, a Vercel function) and is never sent to the browser. Each visitor gets up to 20 AI answers
  every 10 minutes, and answers are kept short. Without a key, or if the AI is busy, the buddy uses its built-in rules.
  To switch it on, add `GEMINI_API_KEY` in Vercel (Project → Settings → Environment Variables) and redeploy.
  Optionally set `GEMINI_MODEL` (default `gemini-flash-lite-latest`) and `GEMINI_EXAM_MODEL` for exam marking
  (default `gemini-flash-latest`). Locally, run
  `GEMINI_API_KEY=... node tools/serve.js 5791`.
- **Debugger and trace table.** Press **Debug** to step through a program line by line. Click just left of a line
  number (or press F9) to add a breakpoint, then use Continue (F8), Step (F11), Step over (F10), Step out (Shift+F11)
  or Run to cursor. The **Trace** tab shows the variables (arrays drawn as boxes that light up when they change), a
  trace table that fills in like a Paper 2 trace table (one row each time something changes or is output), and the
  files on the "disk" with new and changed lines highlighted.
- **Flowcharts.** The flowchart button in the top bar draws the program as a flowchart with the Cambridge symbols
  (terminator, process, input/output, decision, subroutine), one chart for the main program and one for each procedure
  and function. FOR, WHILE, REPEAT, IF and CASE become decisions with loop-back arrows. Click a shape to jump to its
  line, zoom in and out, and download it as SVG or PNG.
- **Exam mode.** The stopwatch button (or File → Exam mode) starts a timed Paper 2 style question written by the AI:
  short (about 6 marks, 12 minutes) or long (15 marks, 30 minutes), on a topic you pick. The buddy gives no hints and
  the tests stay hidden until you submit (or time runs out). Your answer is then run on the hidden tests and marked by
  the AI against a mark-scheme-style list of points, and a result tab shows the score, each marking point, what to
  improve, the test results and a model answer. Treat the score as a guide, not an official grade.
- **Badges and rare themes.** Settings → Badges (or File → Badges) shows 13 badges you earn as you code: your first
  clean run, fixing errors, passing a full test set, stepping through code in the debugger, drawing a flowchart,
  practice questions, exams, coding late at night, coding on different days and trying themes. Three of them unlock rare
  themes, each with its own buddy: **Aurora** with Lumi the jellyfish (All green), **Retro Terminal** with Floppy the
  disk (Tracer) and **Royal Gold** with Aurum the dragon (Distinction in an exam). Progress is saved in the browser.
- **Past papers and practice.** Ask the buddy for "past papers 0478 2023" (or press **Past papers**) and it lists links
  to that session on PapaCambridge, plus the by-topic page and Cambridge's own subject page. Papers are linked, never
  copied. With AI on, **Practice question** writes a new exam-style question (pick a topic, short or 15 marks) and
  **Use my question** turns a question you paste, photograph or upload as a PDF into the same setup: a question tab, a
  starter code tab, and tests whose expected outputs come from running a hidden model answer (**Show model answer**
  reveals it). Loading practice tests replaces the current tests, with an Undo. **Use my question** also takes the
  official mark scheme (pasted, a photo or a PDF). **Mark my answer** runs your code on the tests and marks it point
  by point against the mark scheme (the official one if you gave it), in a new tab.
- **Split view.** The **Split** button (or Ctrl+\) shows another tab beside the main one: a question next to your
  answer, or two programs side by side. Pick the tab from the list, swap sides, or drag the divider. Run, Debug and
  Tests always use the main tab.
- **Code suggestions switch.** Settings → Code suggestions turns autocomplete, snippets and hover help on or off.
  They are always off during exam mode, so the answer is all your own work.
- **Editor comforts.** Monaco editor with syntax colouring, autocomplete and snippets, hover docs for built-ins,
  `<-` turning into `←` as you type, one-click formatting to Cambridge indentation, 12 example programs,
  a syntax guide with insertable snippets, light and dark themes, share links, autosave and resizable panels.
- **Login page.** When accounts are switched on, visitors who aren't signed in first see a login page (email or
  username and password, forgot password, registration with name, username, email, country and Student or Teacher).
  **Skip** goes straight to the IDE for that visit.
- **Delete several programs at once.** On the website, File → Close several tabs…; in the phone app, tap the tick
  button on the Programs tab (or long-press a program) and tick the ones to delete.
- **Edit profile.** Change your profile picture, name, username and bio on the website or in the phone app; both use
  the same account.
- **Mark an exam (teachers).** Add a school exam's questions and a student's answers (typed, photos or PDFs), plus the
  mark scheme if you have one. The buddy marks every part and explains each mark. Without a mark scheme it writes
  Cambridge-style marking points itself.
- **Accounts and classrooms.** The person button in the top bar signs you in (Supabase). Teachers create a class and
  share its join code, then set tasks: the question open in a Markdown tab, starter code, the tests in the Tests tab
  and an optional mark scheme, or press **Write it with AI** to have the buddy write the whole task (question, starter
  code, checked tests and mark scheme) from a topic and your own idea. Students join with the code, press **Start** on a task (the question opens beside their
  answer) and **Hand in**: their code is run on the tests, marked by the AI when there is a mark scheme, and saved.
  The teacher sees a table of every student's tests passed, mark and time handed in, and can open each answer.
  Tap a name to see that person's profile (picture, username, bio); students can see their classmates too.
  **Class settings** rename a class, add a description, make a new join code, or archive a finished class; a task can
  be edited after it is set (question, mark scheme, due date) or copied to another class.

### Setting up accounts (Supabase)

1. Create a project at [supabase.com](https://supabase.com).
2. In **SQL Editor**, paste all of [`supabase/schema.sql`](supabase/schema.sql) and run it, then run each file in
   [`supabase/migrations/`](supabase/migrations/) in order. This creates the tables and the row level security rules
   (students only see their own work, teachers only see their own classes). This is for a **new** project only;
   the live project's database must not be set up again (see [docs/supabase.md](docs/supabase.md)).
3. In **Authentication → URL Configuration**, set the Site URL to the site's address (for example
   `https://pseudocodecompiler.vercel.app`) so sign-up and password emails link back to it.
4. In Vercel, add `SUPABASE_URL` and `SUPABASE_ANON_KEY` (from **Project Settings → API**) and redeploy.
   Locally: `SUPABASE_URL=... SUPABASE_ANON_KEY=... node tools/serve.js 5791`.
- **Free plan and PseudoIDE Pro (version 1.1, switched off for now).** Daily limits on the AI and teacher features,
  a short rewarded ad for one more use (Android app), or Pro for no limits and no ads. Running code, the editor and joining
  a class stay free. See [docs/monetization.md](docs/monetization.md).

## For developers and AI agents

Start with [AGENTS.md](AGENTS.md). It has the rules for working on this repo, a map of the code, and links to
[`docs/`](docs/): architecture, features, Supabase, deployment, local testing (with fake AI and a fake database),
decisions and the changelog. Every change should update those docs.

## Running it

It is a static site with no build step. Open `index.html` in a browser, or serve the folder:

```
node tools/serve.js 5791
```

then visit http://localhost:5791. The Monaco editor and fonts load from a CDN; without a connection the IDE falls back
to a plain text editor and everything else still works.

## On phones

- **Made for small screens.** On a phone the IDE shows one panel at a time with a bottom nav. The top bar is compact
  with Run always in reach, code wraps to the screen, and the buddy sits in the nav bar. Code is read-only until you
  double-tap it (or press **Edit**), so scrolling never pops up the keyboard.
- **Install the website (PWA).** On a phone, open the site and use **File → Install app** (Android) or
  **Share → Add to Home Screen** (iPhone). It opens full screen and works offline. Desktop browsers don't offer it.
  How it works: [`docs/PWA.md`](docs/PWA.md).
- **Android and iPhone app.** A React Native (Expo) app lives in [`mobile/`](mobile/). It runs the same compiler
  (`js/engine.js`), with undo/redo, syntax colours, line numbers, all the website themes, the compiler buddy and a welcome tour,
  plus the website's tools: flowcharts, the debugger and trace table, tests, files, practice questions and marking,
  exam mode, classes, badges and Markdown notes, programs backed up to your account, reminders, a tablet layout, Urdu, plus Report a problem and Rate the app. Quick start: [`mobile/README.md`](mobile/README.md).
- **Privacy and account deletion.** [Privacy policy](https://pseudocodecompiler.vercel.app/privacy.html) and a
  [delete account](https://pseudocodecompiler.vercel.app/delete-account.html) page; the app has a delete button too. Agents: read [`mobile/AGENTS.md`](mobile/AGENTS.md).
  After changing `js/engine.js` or `js/examples.js`, run `cd mobile && npm run sync-engine` (CI checks this).

## Analytics

When the site is deployed on Vercel, `index.html` loads Vercel Web Analytics from `/_vercel/insights/script.js`
(the plain-HTML setup, since there is no bundler). Turn on **Analytics** in the project's Vercel dashboard to see visits.
The script is skipped on localhost.

## Tests

```
node tests/run.js          # engine test suite
node tests/run.js --show   # also print each example's output
```

## Project layout

| Path | What it is |
| --- | --- |
| `index.html` | Page layout |
| `css/style.css` | Styles and themes |
| `js/engine.js` | Tokenizer, parser, compiler to JavaScript, runtime and formatter |
| `js/app.js` | IDE: editor setup, runner, console, files, settings |
| `js/examples.js` | Example programs and the syntax guide content |
| `js/themes.js` | Colour palettes and textures for the themes |
| `js/flowchart.js` | Draws a program as a flowchart (SVG) |
| `js/buddy.js` | The compiler buddy: characters, reactions, hints and answers |
| `api/buddy.js` | Vercel function that sends buddy questions to Gemini (key kept on the server) |
| `api/config.js` | Vercel function that gives the browser the public Supabase settings |
| `js/classroom.js` | Sign in, classes, tasks and handing in (Supabase) |
| `supabase/schema.sql` | Database tables and security rules for a new Supabase project |
| `supabase/migrations/` | Numbered database changes (run in order) |
| `tools/dev/` | Fake AI and fake Supabase for local testing |
| `AGENTS.md`, `CLAUDE.md`, `docs/` | Handover docs for developers and AI agents |
| `tests/run.js` | Engine tests |
| `tools/serve.js` | Tiny local web server |
| `manifest.webmanifest`, `sw.js`, `js/pwa.js`, `css/pwa.css` | Installable phone app (PWA), see `docs/PWA.md` |
| `mobile/` | Android and iPhone app (Expo / React Native), see `mobile/AGENTS.md` |
