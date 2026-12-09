# Changelog

Newest first. Add a line for every change you push (date, then what changed for the user). Git history has the detail.

## 2026-12-10 (branch monetization-1.1, not on the live site)
- Phone app 1.1.0 (versionCode 2): the same free plan as the website, switched off by default. A "watch a short ad for 1 more, or get Pro" sheet (never during an exam), AdMob rewarded ads with family-safe settings (test ads in dev and test builds), a Pro screen with Google Play prices in local currency, Buy and Restore purchases (RevenueCat), Pro theme tags with 24-hour unlocks, and a 10-program cap. Server: the program cap now counts the phone app's backup format, and schema.sql runs on a fresh project again.

## 2026-12-09 (branch monetization-1.1, not on the live site)
- Website: the free plan, a "watch an ad or get Pro" sheet, a Pro screen with Paddle checkout in local currency, Pro theme tags with 24-hour unlocks, a 10-program cap, and grade exports (CSV and printable PDF) for Pro teachers. All hidden while monetization is off. Local fakes: `--mock-pay`. Owner's limits: AI-written tasks need an ad each (0 free), AI help 3 a day then 1 per ad, practice exam 1 a day then 1 per ad.
- Work in progress: free plan limits, rewarded-ad credits and PseudoIDE Pro. Migration 008 (switched OFF by default, not applied to the live database), server checks in `api/buddy.js`, new `api/ad-reward.js` (AdMob server-side verification) and `api/billing-webhook.js` (RevenueCat and Paddle). 

## 2026-12-07
- Release 1.0.0 of the phone app for Google Play: `versionCode` 1 in `mobile/app.json`, a GitHub workflow that builds
  the unsigned release bundle (`android-release.yml`, signed afterwards with the upload key, see STORE-RELEASE.md), the
  privacy policy now says classmates can see each other's public profile, and the Data safety answers are updated.
- Fixed: Mark an exam often failed with "The AI could not mark this exam this time" on real exams. The newer Gemini
  models count their thinking toward the output limit, so a long exam ran out of room (or out of the 60 seconds) before
  the answer was finished. It now has five times the room and up to 5 minutes (`vercel.json` maxDuration 300), falls
  back to the other model when there is time, says why when it still fails, and logs the reason.
- See other people's profiles. Tap a name in a task's results or a class's student list (teachers), or your teacher's
  name or a classmate (students, under **Classmates** in each class), to see their picture, username, bio and the
  classes you share. Never their email, and only people you share a class with. Each profile has a Report link. On the
  website and in the app (new Profile screen). Part of migration 007.
- More ways for teachers to manage classes, on the website and in the app. **Class settings** (in each class) rename
  it, add a short description students see, make a new join code, archive a finished class (hidden from students, no
  new joins, everything kept) or delete it. A task can now be **edited** after it is set (title, question, starter code,
  mark scheme, due date) and **copied to another class**. Needs migration 007.
- Teachers can have the buddy write a class task. New task now starts with **Write it with AI**: pick a topic and a
  size like a practice question, add your own idea if you like, and the buddy writes the question, starter code, tests
  (checked by running its model answer) and a mark scheme. Everything stays editable before you press Set the task, and
  the model answer shows only to the teacher. On the website and in the phone app; What's new announces it.

## 2026-12-06
- Phone app, for Google Play's rules: a **Report** link under every AI answer, practice question, marking and exam marking, and on other people's pictures and bios in Classes (which now show each person's picture and bio). Reports go to the owner. Crash reports switch on by putting the Sentry DSN in `mobile/app.json`. New store screenshots (debugger, flowchart, exam marking, tablet) and an updated store listing with reviewer login instructions.
- Easier to find the new features. The welcome tours (phone app, and the website on phones) have three new pages: programs and notes, flowchart / debugger / tests / practice questions, and your account (profile, classes, Mark an exam). People who already used PseudoIDE get a one-time "What's new" with a "Show me" button for each feature (reopen it from Account → What's new in the app, or File → What's new on the website). Edit profile, Mark an exam and Close several tabs wear a small NEW label until first used, and tapping your picture on the app's Account tab opens Edit profile.
- Phone app: the + button (Code tab and Programs tab) asks whether to make a pseudocode program or a Markdown note. The website is unchanged (the file name decides).
- Delete several programs at once. Phone app: Programs tab → the tick button (or a long press), tick programs or Select all, then Delete, with a confirmation. Website: File → Close several tabs…, with Select all, a confirmation and Undo.
- Teachers: **Mark an exam** (website classroom and phone app Classes). Add a school exam's questions and one student's answers, typed or as photos/PDFs, and optionally the mark scheme. The buddy marks every part: with the mark scheme when given, otherwise it writes Cambridge-style marking points first, like practice questions. Nothing is saved; copy, print or share the report.
- **Edit profile** on the website (classroom footer) and in the phone app (Account → Edit profile): profile picture, first and last name, username and a short bio, saved to the same account so both stay in step. Needs migration 006. Deleting an account also removes its picture.
- Phone app: switched-off options are easy to see in light themes (the off switch now has a grey track and a white knob in every theme).
- Tests: the phone app's web checks now run the engine in its own browser process, like on a phone, so the endless-loop check passes in headless Chrome and on GitHub.
- Phone app: more automated tests. The web checks now cover flowcharts, the debugger, Files, tests, notes, Urdu and the tablet layout, and a new check runs sign-in, program backup, classes, hand-in and Report a problem against a fake database. Both run on GitHub for every app change.
- Phone app: screen reader pass on every screen added since launch (roles and labels on all buttons, inputs and switches, section headings, spoken status messages), and a ⋯ menu item to set a breakpoint on the current line without tapping the line numbers. A test now fails if a new button or input has no label.
- Phone app: Urdu (اردو). Settings → Language (Same as phone, English, اردو), also on the first page of the welcome tour. Every screen, message, reminder and error is translated; pseudocode, the compiler's messages and the syntax guide stay in English, like the exam. In Urdu the buddy is asked to answer in simple Urdu.
- Phone app: tablet layout. On a tablet or any screen 760 points wide or more, the code stays on the left with Input, Output and Debug on the right, and forms and lists keep a readable width.
- Phone app: reminders. A daily practice reminder (Settings, pick 4, 6 or 8 pm) and a reminder a day before a class task is due (or an hour before, if it is due sooner), cancelled when you hand in. Tapping one opens practice or My classes.
- Phone app: anonymous usage counts (which features get used, once per feature per launch, no account or device id), with an off switch in Settings. Privacy policy and Data safety updated.
- Phone app: programs are backed up to your account when you are signed in, so they appear on any phone you sign in on (Account shows when they were last backed up; Settings → Back up programs turns it off). Deleting a program on one phone deletes it everywhere.
- Phone app: Report a problem and Rate the app (Account → About). A report sends your message, an optional email, the app version and the last error to the owner. The buddy is now drawn as each theme's character (the owl and friends), like on the website, and looks thoughtful while it works.
- Database: migration 005 adds `feedback`, `app_events` and `user_programs` (applied to the live project).
- Phone app: Use my question can now take a photo, pick a photo, or pick a PDF of the question and of its mark scheme, like the website. Privacy policy and Data safety notes updated for photos, PDFs and the camera.

## 2026-12-05
- Phone app: Markdown notes (⋯ menu → New note). A note ends in .md, is not checked or run, and has Write and Preview, like the website's .md tabs.
- Phone app: Classes (Account → My classes). Students join with a code, start tasks (question, starter code and tests open as a new program) and hand in from the question screen, with marking when the teacher gave a mark scheme. Teachers create classes, set tasks from the open program (with a due date), see who handed in with test results and marks, open each student's code, and remove students or delete classes and tasks.
- Phone app: Exam mode (⋯ menu → Exam mode). A timed Paper 2 question (short: 12 minutes, long: 30 minutes) with a countdown bar on the Code tab, hidden tests, no buddy help until you submit, then marking point by point with the model answer. Earns the exam badges.
- Phone app: Buddy extras. Practice questions (pick a topic, short or 15 marks), Use my question (paste a question and its mark scheme), Mark my answer (runs the tests, then marks point by point), and Past papers links. The question opens as a new program with starter code and tests, and the Code tab shows a link back to it. Buddy answers now show headings, lists, tables and links.
- Phone app: Files (see, edit, rename, share and delete the text files programs use), View JavaScript, and Share program (a link that opens the program on the website). All in the ⋯ menu.
- Phone app: Tests (⋯ menu → Tests). Run all tests with contest-style verdicts (Accepted, Wrong answer, Runtime error, Time limit), see the first different line, add your own tests, or generate tests from your code that wait for your review. Examples that come with tests, like Rainfall statistics, bring them along.
- Phone app: debugger and trace table (⋯ menu → Debug and trace table). Step, step over, step out, continue; tap a line number for a red breakpoint dot; a Debug view shows the variables and arrays (changes in yellow), a Paper 2 style trace table (tap a line to see it in the code) and the files on the disk.
- Phone app: flowchart of your program (⋯ menu → Flowchart), drawn by the website's flowchart code. Pinch or tap to zoom, tap a shape to jump to its line, and share it as a picture.
- Privacy policy: the contact line now points to the developer contact on the Google Play page.
- Phone app: badges, the same 14 as the website and synced with your account (Account → Badges). Rare themes are locked until their badge is earned, like on the website.
- Phone app: an eye button on every password box to show or hide the password.
- Launch checklist re-checked for the new build: the Data safety answers now cover the Buddy and sign-up in the app, the store listing mentions the buddy and themes, two new store screenshots (Buddy, themes), and the welcome tour points to the Buddy tab.
- Phone app: the keyboard no longer covers what you type. The Buddy box, sign-in and sign-up forms and the code key row move up above it, and the code scrolls so the line you are typing on stays in view.
- Phone app: create an account and reset your password inside the app (before, both buttons opened the website). Sign-up has the same fields as the website, a country search and an "I'm 13 or older" check.
- Phone app: all 16 website themes (Account → Theme), and the compiler buddy as a new Buddy tab. The character changes with the theme, and it can see your code and your last error.
- Phone app: fixed syntax colours not showing on Android (the coloured layer is now drawn on top of the typing box), and added a New program button on the Code screen and at the top of Programs.
- GitHub now builds a test APK of the phone app (Actions → "Android test APK"), so it can be installed on an Android phone without Expo or Play.
- Welcome tour on phones for the website too (4 short pages, shown once after the login page, Skip any time). Before this only the store app had it.
- Phone app launch must-haves: undo and redo, syntax colours and line numbers in the editor, a welcome tour, a friendly crash screen with crash reports (Sentry, off until a DSN is set), over-the-air updates (expo-updates), bigger buttons and clearer text, Android Back goes from Input/Output to Code, and a new app icon. Store listing text, screenshots and a feature graphic are in `mobile/store/`.
- New privacy policy page (`/privacy.html`) and account deletion: "Delete my account" in the app, and a web page (`/delete-account.html`) for Google Play. Uses the new `delete_my_account` function (migration 004).
- Fixed: the editor lost all its styles (visible input box, cursor in the wrong place, no line numbers) because of a preload tag for Monaco's CSS. That tag is removed.
- Faster on phones: theme textures are drawn once as bitmaps instead of SVG noise filters, Supabase is only loaded for signed-in users or when someone starts to sign in, the Monaco editor download starts earlier, and the looping buddy animations, modal blur and editor animations are off on phones.
- Phone layout cleanup: compact icon top bar with Run always visible (down to 320px wide), wrapped code with a readable font, bigger tap targets, the buddy moved into the bottom nav, and full-width messages. After the keyboard is closed, the code locks again, so only a double-tap opens it.
- The site can be installed on phones (PWA: File → Install app, or Add to Home Screen on iPhone) and opens offline. Desktop is unchanged.
- New Android and iPhone app in `mobile/` (Expo / React Native) using the same compiler, ready to test with Expo Go. Docs in `mobile/AGENTS.md` and `docs/mobile.md`.
- Handover docs for future agents: `AGENTS.md`, `CLAUDE.md` and `docs/`. Local fakes in `tools/dev/` (`--mock-ai`, `?mock=supabase`).
- Fixed students' "My classes" error (an ambiguous Supabase embed; the foreign key is now named). Light/dark switch on the login page.
- Proper link preview (Open Graph image and tags) when the site is shared.

## 2026-12-04
- Per-account badges and progress (`user_progress`, migration 003).
- Login page with registration and username sign-in (migration 002). The split view is merged into the tab bar. Ctrl+N and Ctrl+W where the browser allows.
- Teacher and student accounts with classrooms, tasks and hand-ins (Supabase).
- Split view, and a code suggestions switch (off during exams).
- The buddy marks answers against a mark scheme, including an official one.
- Badges that unlock three rare themes, each with its own buddy.
- Exam mode: timed questions marked against a mark scheme.
- Flowcharts with Cambridge symbols.
- Step-through debugger with a trace table, array boxes and a file view.
- Buddy: past paper links, AI practice questions, and loading your own question.
- Buddy answers with Google Gemini through a Vercel function.
- Theme textures, and a compiler buddy for each theme.
- Theme picker with twelve original themes (thirteen with Daylight).

## 2026-12-03
- Generated test cases, which need review before they lock in.
- Vercel Web Analytics.
- The site names both O Level 2210 and IGCSE 0478.

## 2026-12-02
- First version: the pseudocode engine (tokenizer, parser, JS compiler, runtime, tests) and the IDE (Monaco editor,
  input and output, files, syntax guide).
- Tests tab with Codeforces-style verdicts, and the rainfall example's tests.
- Phone layout, editor tabs, Markdown preview, logo and favicon.
