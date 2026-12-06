/** User settings (theme, editor, runner), saved on the phone. Read with `useSettings()`. */
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { getLocales } from 'expo-localization';
import { useColorScheme } from 'react-native';

import { setLang, type Lang } from '@/i18n';
import { setAnalyticsEnabled, track } from '@/lib/analytics';
import { KEYS, loadJSON, saveJSON } from '@/lib/storage';
import { paletteFor, type Palette } from '@/theme/colors';

export type Settings = {
  /** 'system' (follow the phone), or a theme id from src/theme/colors.ts THEMES (the website's themes). 'dark' and 'light' are kept from older versions. */
  theme: string;
  /** Code font size in points. */
  fontSize: number;
  /** Every variable must be DECLAREd (same as the website's strict mode). */
  strict: boolean;
  /** When the Input box runs out, ask in the Output tab instead of failing. */
  interactive: boolean;
  /** Turn "<-" into "←" while typing. */
  autoArrow: boolean;
  /** Coloured code. Off = plain text editor (a fallback if colours ever misalign on a phone). */
  highlight: boolean;
  /** The first-run welcome tour has been seen. */
  onboarded: boolean;
  /** When signed in, back programs up to the account (ProgramBackup.tsx). */
  backup: boolean;
  /** Send anonymous feature counts (src/lib/analytics.ts). */
  analytics: boolean;
  /** Daily practice reminder (src/lib/reminders.ts) and its hour (0–23). */
  practiceReminder: boolean;
  reminderHour: number;
  /** Remind about class tasks before they are due. */
  dueReminders: boolean;
  /** 'system' follows the phone (Urdu if the phone is in Urdu), or 'en' / 'ur' (src/i18n). */
  language: 'system' | 'en' | 'ur';
  /** The "What's new" id last shown (src/lib/whatsNew.ts). */
  whatsNewSeen: string;
  /** Features opened at least once, so their "New" label goes away. */
  seenNew: string[];
};

export const DEFAULT_SETTINGS: Settings = { theme: 'system', fontSize: 14, strict: false, interactive: true, autoArrow: true, highlight: true, onboarded: false, backup: true, analytics: true, practiceReminder: false, reminderHour: 18, dueReminders: true, language: 'system', whatsNewSeen: '', seenNew: [] };

type Ctx = {
  settings: Settings; update: (patch: Partial<Settings>) => void; colors: Palette; loaded: boolean;
  /** The theme in use as a website theme id ('system' resolved), e.g. for picking the buddy character. */
  themeId: string;
  /** The app language in use ('system' resolved). */
  lang: Lang;
};
const phoneLang = (): Lang => { try { return getLocales()[0]?.languageCode === 'ur' ? 'ur' : 'en'; } catch { return 'en'; } };
const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const scheme = useColorScheme();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    loadJSON<Partial<Settings>>(KEYS.settings, {}).then((s) => { setSettings({ ...DEFAULT_SETTINGS, ...s }); setLoaded(true); });
  }, []);
  useEffect(() => {
    if (!loaded) return;
    setAnalyticsEnabled(settings.analytics);
    track('app_open');
  }, [loaded, settings.analytics]);
  const lang: Lang = settings.language === 'system' ? phoneLang() : settings.language;
  useEffect(() => { setLang(lang); }, [lang]);

  const value = useMemo<Ctx>(() => {
    return {
      settings,
      loaded,
      lang,
      colors: paletteFor(settings.theme, scheme),
      themeId: settings.theme === 'system' ? (scheme === 'light' ? 'daylight' : 'midnight')
        : settings.theme === 'dark' ? 'midnight' : settings.theme === 'light' ? 'daylight' : settings.theme,
      update: (patch) => setSettings((s) => { const n = { ...s, ...patch }; saveJSON(KEYS.settings, n); return n; }),
    };
  }, [settings, scheme, loaded, lang]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const c = useContext(SettingsContext);
  if (!c) throw new Error('useSettings must be used inside <SettingsProvider>');
  return c;
}

/** Shortcut for the current colour palette. */
export const useTheme = () => useSettings().colors;
