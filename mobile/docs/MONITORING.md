# Crash reporting (Sentry)

Code: `src/lib/monitoring.ts` (init, `reportError`, `wrapRoot`), `src/components/CrashScreen.tsx` (friendly crash screen,
shown by the `ErrorBoundary` export in `src/app/_layout.tsx`), `metro.config.js` (Sentry Debug IDs), the
`@sentry/react-native/expo` plugin in `app.json`.

## How it behaves

- **Off** in development / Expo Go, and off whenever `EXPO_PUBLIC_SENTRY_DSN` isn't set. So nothing is sent until the
  owner switches it on.
- Privacy (must match `../../privacy.html` and `DATA-SAFETY.md`): `sendDefaultPii: false` (no IP, no user), no session
  replay, no screenshots, console breadcrumbs dropped (program output can appear there). Never put user code, input or
  output into `reportError(..., extra)`.
- Tags each report with the EAS Update id and channel (`docs/UPDATES.md`), so you know which update crashed.
- A screen crash shows `CrashScreen` ("Try again" / "Restart the app") instead of a blank page and reports the error.

## Switching it on (owner, once)

1. Create a free account at sentry.io. Create an organization with slug **`pseudoide`** and a React Native project
   named **`pseudoide-mobile`** (or change `organization` / `project` in `app.json` to match yours).
2. Copy the project's **DSN** (Settings → Client Keys). It's not secret.
3. Create an **Organization Auth Token** (Settings → Auth Tokens). This one IS secret.
4. **Simplest:** paste the DSN into `app.json` → `expo.extra.sentryDsn` (it's public by design, so the repo is fine).
   Every build (EAS or the GitHub APK workflow) then reports crashes. Readable stack traces also need step 5 below,
   but crash reports work without it. Or store both in EAS (the token must never go in the repo):
   ```bash
   npx eas-cli@latest env:create --name EXPO_PUBLIC_SENTRY_DSN --value "<dsn>" --environment production --environment preview --visibility plaintext
   npx eas-cli@latest env:create --name SENTRY_AUTH_TOKEN --value "<token>" --environment production --environment preview --visibility secret
   ```
5. In `eas.json`, delete the `"SENTRY_DISABLE_AUTO_UPLOAD": "true"` lines, so builds upload source maps.
6. After `eas update`, upload source maps too: `npx sentry-expo-upload-sourcemaps dist`.

Test it: make a preview build, add a temporary button that throws, press it, and check the issue appears in Sentry
with readable file names. Remove the button.
