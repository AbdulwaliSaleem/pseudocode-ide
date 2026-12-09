# Play Console: Data safety and App content answers

Copy these into Play Console → **App content**. They match the code as of 2026-12-07 and the privacy policy at
`https://pseudocodecompiler.vercel.app/privacy.html` (`../../privacy.html`). **If you add an SDK, analytics, ads, or a
new kind of data, update this file, the privacy policy and the Play form together.**

## App content

| Question | Answer |
| --- | --- |
| Privacy policy URL | https://pseudocodecompiler.vercel.app/privacy.html |
| Ads | 1.0.0: No. **1.1 (once released): Yes**, rewarded ads only (see below) |
| App access | Most features work without an account. For review, give a test **student** login (Account tab). |
| Target audience | 13 and over (13–15, 16–17, 18+). Don't pick under-13 groups: that brings in the Families policy. The privacy policy says accounts are 13+. |
| Content rating | Education / reference app; no violence, no user-to-user chat, no gambling. Users who share a class can see each other's name, username, picture and bio, so answer **Yes** to "Can users interact or share content?" (see the handoff guide for every IARC answer). |
| Account deletion | In-app: Account → Delete my account. Web link: https://pseudocodecompiler.vercel.app/delete-account.html |
| Government / financial / health features | No |

## Data safety form

**Does your app collect or share any of the required user data types?** Yes.
**Is all of the user data collected by your app encrypted in transit?** Yes (HTTPS only).
**Do you provide a way for users to request that their data is deleted?** Yes (in-app and the web link above).

| Data type (Play's names) | Collected | Shared | Optional? | Purposes |
| --- | --- | --- | --- | --- |
| Personal info → Email address | Yes | No | Optional (only with an account) | App functionality, Account management |
| Personal info → Name | Yes | No | Optional | App functionality, Account management |
| Personal info → User IDs (username) | Yes | No | Optional | App functionality, Account management |
| Personal info → Other info (country, student/teacher) | Yes | No | Optional | App functionality |
| App activity → Other user-generated content (hand-ins, badge progress, programs backed up to the account) | Yes | No | Optional | App functionality |
| App activity → Other user-generated content (questions and code sent to the Buddy, practice questions pasted in, answers sent for marking) | Yes, processed ephemerally | No | Optional (only when you ask the Buddy) | App functionality |
| Photos and videos → Photos (a photo of an exam question or mark scheme the student chooses to add; a teacher's photos of an exam and a student's answers in Mark an exam) | Yes, processed ephemerally | No | Optional (only when you add one) | App functionality |
| Photos and videos → Photos (profile picture, Edit profile) | Yes, stored | No | Optional | App functionality, Account management |
| Personal info → Other info (bio, Edit profile) | Yes | No | Optional | App functionality |
| App info and performance → Other app performance data / Personal info → Email address (a "Report a problem" message, the app version and system, and an email only if the user types one) | Yes | No | Optional (only when the user sends a report) | App functionality (support) |
| App activity → App interactions (which features were used, e.g. Run or Flowchart; no user or device id) | Yes | No | Optional (Settings → Share anonymous usage counts) | Analytics |
| Files and docs (a PDF of an exam question or mark scheme the student chooses to add) | Yes, processed ephemerally | No | Optional (only when you add one) | App functionality |
| App info and performance → Crash logs, Diagnostics | Only once Sentry is switched on (`extra.sentryDsn` in app.json). **Release 1.0.0 (versionCode 1) has no DSN, so leave this row out for it.** | No | Not optional | Analytics (crash fixing) |

Notes for the form:
- "Shared" means sent to a third party for *their* use. Supabase, Vercel, Google Gemini and Sentry process data **on our
  behalf** (service providers), which Play doesn't count as sharing.
- Programs and settings saved only on the phone are not "collected" (they never leave the device).
- The Buddy tab sends the question, the open program's code and its last error to our server and Google Gemini to make
  the answer. Nothing is stored, so tick "processed ephemerally" for that row.
- Accounts can be created in the app (Account → Create an account), so answer "Yes" to "Can users create an account
  in your app?" and give the delete-account web link.
- **Report** links (AI answers, other people's profiles) send the reported text with the reporter's account id, like
  "Report a problem", and are covered by that row.
- Name, username, picture and bio are shown to people who share a class with the user (never the email to
  classmates). Showing data to other users of the app is not "sharing" in Play's sense, but the privacy policy says it.
- A profile picture is uploaded only when the user picks one in Edit profile (256 px, Supabase storage, public link),
  and is deleted with the account. Teachers' Mark an exam photos and PDFs go to Gemini once and are not stored.
- Photos and PDFs are only sent when the student adds one in Buddy → Use my question, to read the question with
  Google Gemini. They are not stored. The camera is used only when the student taps Take photo (Android CAMERA
  permission, asked at that moment). Storage, media and microphone permissions are blocked in `app.json`.
- Reminders are local notifications scheduled on the phone (no push server, no push token). Android 13+ asks for
  POST_NOTIFICATIONS only when the student turns on the practice reminder or has a class task with a due date.
  RECEIVE_BOOT_COMPLETED keeps them after a restart. Nothing is collected for this.
- No location, contacts, audio, device IDs or advertising ID are collected.

## Version 1.1: ads and subscriptions (change these answers when 1.1 is released)

Version 1.1 adds Google AdMob rewarded ads and Google Play subscriptions through RevenueCat
([MONETIZATION.md](MONETIZATION.md)). The answers above are for 1.0.0. For 1.1, update the privacy policy
(`../../privacy.html`) and the Play forms together:

- **Ads: Yes.** Rewarded ads only, started by the user, never during exam mode. Content rating G, non-personalised
  ads only, child-directed age treatment.
- **In-app purchases: Yes** (PseudoIDE Pro monthly and yearly, Google Play Billing).
- Data safety, new rows:
  - *Device or other IDs* (the advertising ID, read by the Google Mobile Ads SDK): Collected **and shared** with
    Google (AdMob) for **Advertising or marketing** and **Fraud prevention, security and compliance**. Not optional
    while ads are used. Remove the line "No ... advertising ID are collected" above.
  - *App activity → App interactions* (ad views and clicks, measured by the Ads SDK): Collected and shared with
    Google, Advertising.
  - *App info and performance → Diagnostics* (Ads SDK): Collected, shared with Google.
  - *Financial info → Purchase history* (which plan, when it renews; through RevenueCat and Google Play): Collected,
    not shared (RevenueCat is a service provider), App functionality. No card details ever reach the app or our server.
  - The account id is sent with each rewarded ad (server-side verification) so the reward goes to the right account.
- Target audience stays **13 and over**. The ads are still set up as for children (rating G, child treatment) to be safe.
- The Android manifest gains `com.google.android.gms.permission.AD_ID` from the Ads SDK. Play asks about it in
  App content → Advertising ID: answer **Yes, for advertising**.
