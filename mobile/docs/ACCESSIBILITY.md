# Accessibility and comfort rules

Checked for the Play Store launch (2026-12-05). Keep new screens to these rules.

- **Touch targets** at least 44×44 (Android asks 48dp including spacing): `Button` is 46 (small 40), icon buttons 44,
  key-row keys 44. Use `hitSlop` for anything visually smaller.
- **Contrast**: text colours in `src/theme/colors.ts` pass WCAG AA (4.5:1) on panels: dark `muted #848da4` (5.7:1),
  light `muted #6b7280` (4.8:1). Filled buttons use `accentBtn #6352e8` so white text is 5.4:1. Re-check with any
  contrast checker when changing colours.
- **Screen readers**: every icon-only button has `accessibilityLabel`; tabs use `accessibilityRole="tab"` with
  `selected`; run results, errors and "waiting for input" are announced with `AccessibilityInfo.announceForAccessibility`
  (Code screen). The code overlay and gutter are hidden from screen readers (the TextInput carries the code), so
  breakpoints can also be set from ⋯ → "Breakpoint on line N" (the cursor's line).
- **Screen reader pass, 2026-12-06** (all screens added since launch): every `Pressable` has a role and a label or
  text, every `TextInput` and `Switch` has a label, section titles are `accessibilityRole="header"`, and status or
  error lines that appear after an action (classes, sign-in, marking, report) are `accessibilityLiveRegion="polite"`.
  `npm run test:editor` checks the roles and labels on every screen, so a new unlabelled button fails CI.
- **Languages**: English and Urdu (`src/i18n/`). Labels and hints are translated too, so TalkBack reads Urdu.
- **Switches**: use `Toggle` (`src/components/ui.tsx`): the off track uses the theme's `muted` colour, so off is visible
  on light themes too (Android's default off track nearly disappears on a white card).
- **Text size**: Account → Code size (11–22). System font scaling is respected for UI text.
- **Android Back**: on the Code screen, Back from Input/Output returns to Code instead of leaving the app.
- **Motion**: no auto-playing animations. Haptics are light and only on run/undo.
- **Plain editor fallback**: Account → Syntax colours off removes the colour overlay (also useful if a phone's font
  ever makes the overlay drift).
