# Updates without a store review (EAS Update / expo-updates)

`expo-updates` is installed and configured in `app.json` (`updates`, `runtimeVersion: { policy: "appVersion" }`) and
`eas.json` (`channel` per build profile). It must be in the **first** store build, which is why it's there now.

## How it works

- A store build contains the native app plus a JavaScript bundle. `eas update` publishes a new JavaScript bundle to a
  channel (`production` or `preview`). Phones download it in the background on launch and use it **the next time the
  app starts** (`checkAutomatically: ON_LOAD`, `fallbackToCacheTimeout: 0`, so startup never waits for the network).
- `runtimeVersion` = the app `version` in `app.json`. An update only reaches builds with the same version.

## What can ship as an update vs a new store build

| Change | How to ship |
| --- | --- |
| Screens, text, styles, bug fixes in `src/`, engine sync (`js/engine.js`), examples | `eas update` |
| New native library (anything that changes `package.json` native deps), `app.json` native settings, icons, splash, permissions | Bump `version` in `app.json`, new store build |

Google Play allows updates that fix bugs or improve the app; don't use them to change what the app fundamentally is
without a review.

## Finishing the setup (owner, once, needs an Expo login)

```bash
cd mobile
npx eas-cli@latest login
npx eas-cli@latest init                  # links the project, adds extra.eas.projectId to app.json
npx eas-cli@latest update:configure      # adds updates.url = https://u.expo.dev/<projectId> to app.json
```
Commit the `app.json` changes **before** the first store build.

## Publishing an update

```bash
cd mobile
npm run verify
npx eas-cli@latest update --channel production --message "Fix: …"
npx sentry-expo-upload-sourcemaps dist     # once Sentry is on (docs/MONITORING.md)
```
Try it on the `preview` channel first (install a preview build, publish to `--channel preview`, restart the app twice).
If an update is bad: `npx eas-cli@latest update:republish` the previous update group, or roll back in the expo.dev dashboard.
