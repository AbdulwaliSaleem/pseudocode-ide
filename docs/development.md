# Developing and testing locally

## Run it

```bash
node tools/serve.js 5791                 # http://localhost:5791 (moves to the next port if busy)
node tools/serve.js 5791 --mock-ai       # fake Gemini answers, no key needed
GEMINI_API_KEY=... node tools/serve.js 5791        # real AI locally (never commit the key)
SUPABASE_URL=... SUPABASE_ANON_KEY=... node tools/serve.js 5791   # real Supabase locally
```

`tools/serve.js` serves the folder with no caching, and runs `api/buddy.js` and `api/config.js` the way Vercel does.
Opening `index.html` straight from disk also works, but then there are no `api/` routes.

## Fakes for testing without real services (tools/dev/)

- **Fake AI**: `--mock-ai` loads `tools/dev/gemini-mock.js`, which patches `fetch` for Google's API. It returns:
  - a fixed marking result (4 out of 6) for marking prompts;
  - a fixed two-part exam result ("Year 10 mock, Paper 2", 4 out of 6) for Mark an exam;
  - a fixed practice question ("Club fees") for practice and convert prompts;
  - "mock chat answer" for everything else.

  If you change the prompts or JSON in `api/buddy.js`, update the mock to match.
- **Fake Supabase**: open `http://localhost:5791/?mock=supabase`. This works on localhost only, and never on the live
  site. `js/classroom.js` then loads `tools/dev/supabase-mock.js` instead of the real client. It is an in-memory
  database (it resets on reload) with sign-up, sign-in, `join_class`, `email_for_login`, `username_available` and the
  table queries the app uses. It also fakes profile updates, `set_my_username` and the `avatars` storage bucket
  (pictures are kept as blob URLs).
  - From the browser console: `window.__sbMock` is the client, `window.__db` holds the tables, and
    `window.__users` holds the accounts.
  - A quick teacher and student run:
    ```js
    const sb = window.__sbMock;
    await sb.auth.signUp({ email: "t@x.com", password: "pw123456", options: { data: { full_name: "Ms T", role: "teacher" } } });
    const { data: c } = await sb.from("classes").insert({ name: "Year 10", teacher_id: (await sb.auth.getSession()).data.session.user.id }).select().single();
    await sb.auth.signOut();
    await sb.auth.signUp({ email: "s@x.com", password: "pw123456", options: { data: { full_name: "Sam", role: "student" } } });
    Classroom.open();   // then join with c.join_code
    ```
  - The mock only roughly copies RLS. It can't produce PostgREST errors such as ambiguous embeds, so check new
    queries against the real REST API too (see [supabase.md](supabase.md)).
- After testing, clear the test data from the browser: the `localStorage` keys `pide.progress*` and `pide.classTask`,
  and `sessionStorage` `pide.skipLogin`.

## Free plan, ads and Pro (version 1.1)

```bash
node tools/serve.js 5791 --mock-ai --mock-pay   # then open http://localhost:5791/?mock=supabase
```

`--mock-pay` switches the free plan on with fake ads and a fake checkout. See [monetization.md](monetization.md).

## Tests

```bash
npm test                     # = node tests/run.js; must end with "0 failed"
node tests/run.js --show     # also prints each example's output
```

The tests cover the engine: the examples, the language features, error messages, debug mode and test generation.
The UI has no automated tests. Check UI changes in a browser:

- desktop width and a phone width (about 375 px);
- a dark theme and a light theme;
- with and without the fakes above.

## Phones

- **PWA**: `node tools/serve.js 5791`, open it in Chrome with the device toolbar at phone size, reload, and check
  DevTools → Application (manifest loaded, service worker activated). Tick Offline and reload: the IDE should still open.
  At desktop size there must be no manifest link. More in [PWA.md](PWA.md).
- **Store app**: `cd mobile && npm install && npm start`, then scan the QR code with Expo Go. `npm run verify` runs
  the quick checks CI runs (the web end-to-end checks need a web build: see [mobile/docs/TESTING.md](../mobile/docs/TESTING.md)).
  More in [mobile/AGENTS.md](../mobile/AGENTS.md).
- **Store app on a real Android phone without Expo**: GitHub Actions → "Android test APK" builds an installable APK
  (download it from the run's Artifacts). Steps in [mobile/docs/TESTING.md](../mobile/docs/TESTING.md).

## Gotchas

- **After any change to `index.html`'s `<head>` or to how Monaco loads, check the editor on desktop *and* phone.**
  Click into the code and type. Check that the line numbers show, that there is no grey bar over line 1, and that the
  text lands where you tapped. A quick console check: the computed `background-color` of `#editor textarea` must be
  transparent. If it isn't, Monaco's CSS didn't load.

- **Line endings**: `.gitattributes` keeps text files as LF. Don't commit CRLF.
- **Editing files with scripts on Windows**: shell heredocs can mangle `\n` and `\b` inside JavaScript strings.
  Prefer an editor tool, or a small script file that does exact, checked replacements.
- **`js/engine.js` must stay self-contained.** It is turned into a string to run in a Web Worker, so it can't use
  anything defined outside `PseudoEngine()`.
- **Browser-reserved shortcuts**: Ctrl+N, Ctrl+W and Ctrl+T can't be overridden in most browsers. The IDE also binds
  Alt+N and Alt+W.
- **Monaco** comes from a CDN (`monaco-editor@0.52.2`). Offline, `createEditor` falls back to a `<textarea>`. Keep that
  path working.
- **Supabase sessions**: the login page shows only when there is no `sb-*-auth-token` in `localStorage` and the
  visitor hasn't pressed Skip in this tab.
