# Play Console: Data safety and App content answers

Copy these into Play Console → **App content**. They match the code as of 2026-12-05 and the privacy policy at
`https://pseudocodecompiler.vercel.app/privacy.html` (`../../privacy.html`). **If you add an SDK, analytics, ads, or a
new kind of data, update this file, the privacy policy and the Play form together.**

## App content

| Question | Answer |
| --- | --- |
| Privacy policy URL | https://pseudocodecompiler.vercel.app/privacy.html |
| Ads | No, the app has no ads |
| App access | Most features work without an account. For review, give a test **student** login (Account tab). |
| Target audience | 13 and over (13–15, 16–17, 18+). Don't pick under-13 groups: that brings in the Families policy. The privacy policy says accounts are 13+. |
| Content rating | Education / reference app; no violence, no user-to-user chat, no gambling. |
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
| App activity → Other user-generated content (hand-ins, badge progress) | Yes | No | Optional | App functionality |
| App info and performance → Crash logs, Diagnostics | Yes (once Sentry is switched on) | No | Not optional | Analytics (crash fixing) |

Notes for the form:
- "Shared" means sent to a third party for *their* use. Supabase, Vercel, Google Gemini and Sentry process data **on our
  behalf** (service providers), which Play doesn't count as sharing.
- Programs and settings saved only on the phone are not "collected" (they never leave the device).
- AI features send the question and code to our server and Google Gemini to make the answer and are not stored. The app
  doesn't have AI features yet; when they're added, add "App activity → Other user-generated content: App functionality,
  processed ephemerally".
- No location, contacts, photos, files, audio, device IDs or advertising ID are collected.
