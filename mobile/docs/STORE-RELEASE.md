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
| Google Play Console | US$25 once | Needs identity verification. |
| Apple Developer Program | US$99 per year | Needed for TestFlight and the App Store. |

## 2. Link the project to Expo (you, once)

```bash
cd mobile
npx eas-cli@latest login
npx eas-cli@latest init        # creates the project on expo.dev and writes its id into app.json
```
Commit the `app.json` change.

## 3. Android

1. Test build you can install directly (APK):
   `npx eas-cli@latest build --platform android --profile preview` → open the link on your phone and install.
2. Store build (AAB): `npx eas-cli@latest build --platform android --profile production`.
   EAS creates and keeps the signing key for you (say **yes** when asked).
3. In Play Console **(you)**: create the app, fill in the store listing (description, screenshots, icon 512×512 from
   `assets/brand/icon-512.png`, feature graphic 1024×500), content rating questionnaire, data safety form
   (the app stores programs on the device; accounts use email), target audience (students: answer the
   "children" questions carefully), and a privacy policy URL.
4. **New personal accounts must run a closed test first:** at least **12 testers opted in for 14 days in a row**
   before you can apply for production. Upload the AAB to a *Closed testing* track, invite 12+ classmates (Google
   accounts), and keep them opted in for the full 14 days.
5. Then apply for production access in Play Console and roll out.
   Later uploads can be automated: `npx eas-cli@latest submit --platform android` (needs a Google service account key; see Expo's docs).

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
