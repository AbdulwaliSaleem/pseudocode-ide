# Mobile app roadmap

Keep this current: move items to Done when they ship, and add limitations you discover.

## Done (v1.0.0)

- Code screen: editor with `<-` → `←`, symbol/keyword bar above the keyboard, live error bar, format, Run/Stop,
  Input box, interactive INPUT in the Output tab, error card with "Show line".
- Runs the website's own compiler (synced from `js/engine.js`) in a hidden WebView.
- Examples (from `js/examples.js`), syntax guide with Insert/Copy, programs saved on the phone, virtual files kept
  between runs.
- Sign in with the website account (email or username). Settings: theme, code size, strict mode, interactive input.
- EAS build profiles, app icons and splash, CI checks.

## Next (suggested order)

1. **Store prerequisites:** privacy policy page on the website, in-app "Delete my account" (Apple guideline 5.1.1(v)
   expects it for apps with accounts; needs a Supabase function, coordinate with the Supabase work), store screenshots.
2. **Syntax colouring** in the editor (overlay a coloured `Text` under a transparent `TextInput`, or a WebView editor
   such as CodeMirror 6 if performance allows).
3. **Tests tab:** test cases and verdicts like the website (`planTests`/`makeProvider` are in the engine already).
4. **Classes:** join a class, see tasks, hand in (same Supabase tables/RPCs as `js/classroom.js`).
5. **Compiler buddy / AI answers** through the website's `/api/buddy` (never put the Gemini key in the app).
6. Sign-up and password reset inside the app.
7. Debugger and trace table, flowcharts (could reuse `js/flowchart.js` in a WebView).
8. Files tab UI (files already persist; there is no screen to view/edit them yet).
9. Over-the-air updates with `expo-updates` (`eas update`) so fixes ship without a store review.

## Known limitations

- No syntax colouring or line numbers yet (the bar shows `Ln N`).
- Long lines wrap (React Native's multi-line TextInput can't scroll sideways).
- `check`/`format` don't run while a program is running.
- Nothing has been tested on a physical device by an agent: the owner tests with Expo Go.
