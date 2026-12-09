# Releasing to Google Play and the App Store

Written for a first-time publisher. Builds run in Expo's cloud (EAS), so **you don't need a Mac or Android Studio**.
Steps marked **(you)** need your own accounts and can't be done by an agent.

Identifiers (set in `app.json`, they can't change after the first store upload):
- Android package: `com.abdulwalisaleem.pseudoide`
- iOS bundle id: `com.abdulwalisaleem.pseudoide`
- App name: PseudoIDE

## 0. Try it on your phone first (free, 5 minutes)

1. Install **Expo Go** from the Play Store or App Store.
2. On your computer: `cd mobile && npm install && npm start`.
3. Scan the QR code (Android: in Expo Go; iPhone: with the Camera app). Phone and computer must be on the same Wi-Fi
   (or run `npx expo start --tunnel`).

## 1. Accounts (you)

| Account | Cost | Notes |
| --- | --- | --- |
| Expo (expo.dev) | Free | Runs the cloud builds. Free plan has a monthly build allowance. |
| Google Play Console (**organization** account) | US$25 once | The owner's company account is already verified and ready (2026-12-05). Organization accounts don't need the 12-tester closed test. The account's developer email is the contact shown on the store page and named in the privacy policy. |
| Apple Developer Program | US$99 per year | Needed for TestFlight and the App Store. |

## 2. Link the project to Expo (you, once, before the first store build)

```bash
cd mobile
npx eas-cli@latest login
npx eas-cli@latest init                # creates the project on expo.dev and writes its id into app.json
npx eas-cli@latest update:configure    # turns on over-the-air updates (docs/UPDATES.md)
```
Commit the `app.json` changes. Optional but recommended: switch on crash reports (docs/MONITORING.md).

## 3. Android

1. Test build you can install directly (APK):
   `npx eas-cli@latest build --platform android --profile preview` → open the link on your phone and install.
2. Store build (AAB): `npx eas-cli@latest build --platform android --profile production`.
   EAS creates and keeps the signing key for you (say **yes** when asked).
3. In Play Console **(you)**: create the app, then
   - **Store listing**: copy from `../store/listing.md`; icon `../store/icon-512.png`, feature graphic
     `../store/feature-graphic.png`, screenshots `../store/screenshots/0*.png`, tablet screenshots
     `../store/screenshots/tablet-*.png` (for both 7-inch and 10-inch). Remake them with `scripts/store-screenshots.mjs`
     then `scripts/store-frames.py`.
   - **App access**: the text and steps are in `../store/listing.md` → "App access" (a review teacher login).
   - **App content**: answers in `DATA-SAFETY.md` (privacy policy URL, ads: no for 1.0.0, **yes from 1.1** (see its
     "Version 1.1" section and `MONETIZATION.md`), target audience 13+, data safety,
     account deletion URL, a test login for reviewers).
4. Test first: upload the AAB to **Internal testing** (up to 100 testers, available in minutes), install it from the
   Play link on a few phones, and go through `TESTING.md` → "On a cheap Android phone".
5. Then promote the release to **Production** (start with a staged rollout, e.g. 20%) and send it for review.
   (Personal accounts made after Nov 2023 must first run a 12-tester, 14-day closed test; organization accounts don't.)
   Later uploads can be automated: `npx eas-cli@latest submit --platform android` (needs a Google service account key; see Expo's docs).

### Signed release without EAS (how 1.0.0 was made, 2026-12-07)

The owner's uncle publishes the app from his own Play Console account, so release 1.0.0 was built on GitHub instead
of EAS and signed with an **upload key** that never goes to GitHub:

1. Bump `expo.android.versionCode` in `app.json` (1 for the first upload, then 2, 3, ...) and `expo.version` if needed.
2. Push to the branch `android-release` (or Actions → "Android release (unsigned)" → Run workflow). The workflow
   (`.github/workflows/android-release.yml`) builds an unsigned `.aab` and force-pushes it to the branch
   `release-build`.
3. `git fetch origin release-build` and copy the `.aab` out, then sign it with the upload key:
   `jarsigner -sigalg SHA256withRSA -digestalg SHA-256 -keystore pseudoide-upload.p12 -signedjar PseudoIDE-1.0.0-vc1.aab PseudoIDE-…-unsigned.aab upload`
   and check it with `jarsigner -verify PseudoIDE-1.0.0-vc1.aab`.
4. Upload it in Play Console. Play App Signing keeps the real app signing key; the upload key only proves uploads
   come from us. If the upload key is lost, the Play account owner can ask Google to reset it (Play Console → Test
   and release → App integrity → Upload key certificate).

The upload key file and its password are kept by the owner (and given to whoever uploads), never in the repo.

### Reports (Play's AI-content and user-content rules)

Every AI answer, AI practice question, AI marking and exam marking has a small **Report** link, and so does any other
person's picture or bio in Classes (`src/components/ReportButton.tsx`). Reports land in the Supabase `feedback`
table with a message that starts `[Report: AI answer]` or `[Report: profile]`. Check them weekly:
`select created_at, message from feedback where message like '[Report:%' order by created_at desc;`
To take down a profile (the report includes the user id):
`update profiles set avatar_url = null, bio = null where id = '<user id>';` then delete `avatars/<user id>/avatar.jpg`
in Storage. Reply within a few days; Play expects reports to be acted on.

## 4. iPhone / iPad

1. Join the Apple Developer Program **(you)**.
2. `npx eas-cli@latest build --platform ios --profile production`. Sign in with your Apple ID when asked;
   EAS creates the certificates and provisioning profiles.
3. `npx eas-cli@latest submit --platform ios` uploads it to App Store Connect. Test it with **TestFlight**.
4. In App Store Connect **(you)**: screenshots (6.9" and 6.5" iPhone, plus iPad because `supportsTablet` is on),
   description, privacy policy URL, App Privacy answers, age rating, and a **demo account** for the reviewer
   (sign-in exists).
5. Submit for review. Things Apple often rejects: apps that are "just a website" (this app has native screens, so
   it's fine), and apps with accounts but no in-app account deletion (see `ROADMAP.md`, item 1).

## 5. Each new version

1. Bump `version` in `app.json` (for example 1.0.0 → 1.1.0). Build numbers increase automatically (`autoIncrement`).
2. `npx eas-cli@latest build --platform all --profile production`, then submit as above.

Before the first release, re-check the current rules on the official pages: Play Console Help ("App testing
requirements for new personal developer accounts") and Apple's App Review Guidelines.
