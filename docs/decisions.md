# Decisions, open questions and known limits

Record here anything the owner decided, anything they rejected or put off, and known problems, so the next agent
doesn't ask again or undo it. Put the newest entries at the top of each list, and date them.

## Owner decisions

- **2026-12-07**: The owner wants people to see each other's profiles (teacher and students, and classmates). Done
  without widening the `profiles` read policy, because that row has the email: `public_profile()` and `class_people()`
  return only public fields, and only for people who share a class.

- **2026-12-05**: The owner's Play developer account is already verified, so no D-U-N-S step. Until there is a support address on the owner's own domain, the privacy policy points to the developer contact on the Play page.

- **2026-12-05**: The owner wants phone app changes batched into one test build (each APK takes about 20 minutes).
  Work on the `mobile-batch` branch and merge to `main` (which starts the build) only when the owner says the list is
  complete. Sign-up in the app asks "I'm 13 or older" to match the privacy policy.

- **2026-12-05**: The phone app has no split view. A phone screen is too narrow for two editors; Code / Input /
  Output tabs and the Programs list do that job. (The owner asked about it after the first phone test.)

- **2026-12-05**: The phone app goes on Google Play first, under a company (organization) Play account, so the 12-tester
  closed test doesn't apply (it needs a D-U-N-S number instead).
- **2026-12-05**: No ads, ever. Money later comes from a Pro subscription built around the AI quota, school licences,
  exam packs and a tip jar, with the core IDE free forever. Plan: `mobile/docs/MONETIZATION.md`.
- **2026-12-05**: Accounts are for ages 13+ (keeps the app out of Play's Families policy). Crash reports send no
  personal data (`sendDefaultPii: false`, no console breadcrumbs).

- **2026-12-05**: Speed on phones matters ("the speed is really terrible"). See "Performance rules" in
  [architecture.md](architecture.md) before adding animations, filters or large libraries.
- **2026-12-05**: Phones must be properly usable ("people actually start using it"). Phones get their own font size and
  word wrap (on by default). On touch screens only a double-tap opens the keyboard, every time.
- **2026-12-05**: The PWA is for phones only: desktop browsers never get the manifest or the install offer.
- **2026-12-05**: The store app is React Native with Expo (`mobile/`), aimed at Google Play and the App Store. It is the
  owner's first mobile app, so store steps are written out in `mobile/docs/STORE-RELEASE.md`.
- **2026-12-05**: The app reuses `js/engine.js` (copied in, checked by CI) instead of a second compiler, and runs it in a
  hidden WebView, because React Native's Hermes engine can't safely compile code at runtime and Stop must be able to kill
  an endless loop. See `mobile/docs/ENGINE-BRIDGE.md`.
- **2026-12-05**: The service worker is network first for the site's own files (no hashed file names, so a cached
  `app.js` with a fresh `index.html` could break after a deploy).

- **2026-12-05**: Keep full handover docs in the repo (`AGENTS.md`, `CLAUDE.md`, `docs/`), and every agent must update
  them with each change.
- **2026-12-05**: The login page gets a light/dark switch with only the two plain themes (Midnight and Daylight), not
  the full theme list.
- **2026-12-06**: Google Play requires in-app reporting of AI-generated content and of user content others can see.
  The app adds a Report link to every AI output and to other people's profiles in Classes, stored in the existing
  `feedback` table (no new table). The owner moderates by hand (STORE-RELEASE.md). The website has no Report links
  yet; Play's rules don't cover it.
- **2026-12-06**: The Sentry DSN may live in `mobile/app.json` (`extra.sentryDsn`): it's a public client key. The
  Sentry auth token for source maps stays out of the repo.
- **2026-12-06**: Making features easier to find (owner asked; Claude chose): longer welcome tours, a one-time
  "What's new" for returning users after an update (never for brand-new users, who get the tour), and NEW labels on
  the new entry points until first use. Rejected: tooltips that pop up over the editor, which get in the way while
  typing on a phone. The website tour stays phones-only, as before; desktop visitors get What's new instead.
- **2026-12-06**: The "program or note" choice on + is only in the phone app. On the website the file name already
  decides (.pseudo or .md) and the owner said that is enough there.
- **2026-12-06**: Edit profile on both the website and the app, on the same `profiles` row. Usernames change through a
  database function so the uniqueness check and the format rule are enforced on the server. Profile pictures are in a
  public bucket (simple to show everywhere), so the privacy policy says anyone with the link can see one.
- **2026-12-06**: Mark an exam is for teacher accounts and saves nothing: the files go to Gemini once and the report
  stays on screen. It uses a stronger model (`GEMINI_EXAM_MODEL`) because reading handwriting and marking a whole paper
  needs more care than a short answer; without a mark scheme it writes Cambridge-style points first, like practice
  marking. The API itself does not check the account role (like the other AI modes), so the per-IP rate limit applies.
- **2026-12-04**: Badges and progress are per account. Every new account starts from zero, and a guest has their own
  progress in the browser.
- **2026-12-04**: Opening the site goes to a login page first (the owner gave reference designs), with **Skip** to use
  the IDE without an account.
- **2026-12-04**: The split view's controls are part of the main tab bar, not a second bar.
- **2026-12-04**: Teacher and student accounts on Supabase, with classrooms, tasks and hand-ins.
- **2026-12-04**: Code suggestions can be switched off, and are always off in exam mode.
- **2026-12-04**: The buddy marks answers against a mark scheme, including an official one the student provides.
- **2026-12-04**: AI uses Google Gemini through a server-side function. The key stays in Vercel only.
- **2026-12-03**: Cover both O Level 2210 and IGCSE 0478 everywhere the course is named.
- **2026-12-02**: The owner is the only commit author: no `Co-Authored-By` lines. Old trailers were removed from history.
- **2026-12-02**: Layout modelled on the USACO IDE: editor on the left, Input/Files top right, Output/Syntax guide
  bottom right.
- **2026-12-02**: The repo is private. Ask before making it public.

## Put off or not done

- **Flowchart → pseudocode** (drawing a flowchart and turning it into code): put off by the owner ("we can see it later").
- **Mobile app (PWA and React Native)**: requested 2026-12-05 and being built separately. See `docs/mobile.md` once it exists.

## Open questions for the owner

- **Who may sign up as a teacher?** Right now anyone can pick "Teacher" when registering. An approval step for teacher
  accounts was offered on 2026-12-04, with no answer yet.

## Known limits

- **2026-12-07**: Mark an exam can take a few minutes on a long paper and is capped at 300 s (Vercel Hobby). If very
  long exams still fail, mark them in two halves; a streaming or background-job version would remove the cap.
- **2026-12-06**: Phone app Urdu: the layout is not mirrored right to left (code always reads left to right, and a
  mirrored layout needs an app restart on Android). Urdu text still lines up on the right. Pseudocode, the
  compiler's error messages, the syntax guide, example names, badge names and the buddy's greetings stay in English,
  because Cambridge 2210 and 0478 papers are in English. The website has no Urdu yet.
- **2026-12-06**: Program backup adds the programs on the phone to whichever account signs in. On a shared phone,
  programs from one student can end up in the next student's account. Turning off Settings → Back up programs stops it.

- Phone checks are done in an emulated browser (320, 360 and 412px wide). Keyboard behaviour can only be checked on a
  real phone.

- The free Supabase mailer sends only a few emails per hour, so confirmation and reset emails can be slow during testing.
- Ctrl+N and Ctrl+W are reserved by most browsers; Alt+N and Alt+W always work.
- The AI rate limit is kept in memory for each function instance, so it is best effort.
- AI marking is a guide, not an official grade, and the UI says so.

## 2026-12-09: Freemium with rewarded ads and Pro (version 1.1)

- The owner changed the earlier "no ads" plan (mobile/docs/MONETIZATION.md): limits on the costly or teacher features,
  a rewarded ad for one more use, or Pro (US$1.99/month, US$14.99/year, shown in local currency). Never ads during an
  exam. AI-written tasks: 0 free (an ad each). AI help: 3 a day, then 1 per ad. Practice exam: 1 a day, then 1 per ad.
- All checks are server side (Supabase triggers and RPCs, api/buddy.js), and ad credits only come from AdMob SSV.
- Website checkout is Paddle (works for a seller in Pakistan; Stripe doesn't). The provider is swappable.
- Web rewarded ads: no provider yet (`WEB_ADS_PROVIDER=none`), so the website offers Pro only at a limit.
- Free themes: Midnight, Daylight and High Contrast (accessibility). Rare themes earned with badges stay earned.
- Everything ships switched off; see [monetization.md](monetization.md) for how to turn it on.
- Phone app: real AdMob IDs only in production builds; dev, EAS preview and the GitHub test APK use Google's test ads
  (`EXPO_PUBLIC_ADS_TEST=1`), so nobody earns invalid clicks. Ads are requested as child-directed, rating G and
  non-personalised even though the Play target audience is 13+, to be safe with school students.
- The 10-program cap on the phone stops new programs and notes, and the server refuses an 11th program in the backup.
  Programs opened from examples, tasks or practice are still created (a student mid-task shouldn't be blocked); they
  just stay off the backup until some are deleted or the user gets Pro.
- No "What's new" item for the free plan until the owner switches it on (it would describe something users can't see).
