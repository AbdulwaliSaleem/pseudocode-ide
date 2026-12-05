/** User settings (theme, editor, runner), saved on the phone. Read with `useSettings()`. */
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useColorScheme } from 'react-native';

import { KEYS, loadJSON, saveJSON } from '@/lib/storage';
import { dark, light, type Palette } from '@/theme/colors';

export type Settings = {
  theme: 'system' | 'dark' | 'light';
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
};

export const DEFAULT_SETTINGS: Settings = { theme: 'system', fontSize: 14, strict: false, interactive: true, autoArrow: true, highlight: true, onboarded: false };

type Ctx = { settings: Settings; update: (patch: Partial<Settings>) => void; colors: Palette; loaded: boolean };
const SettingsContext = createContext<Ctx | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const scheme = useColorScheme();
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    loadJSON<Partial<Settings>>(KEYS.settings, {}).then((s) => { setSettings({ ...DEFAULT_SETTINGS, ...s }); setLoaded(true); });
  }, []);

  const value = useMemo<Ctx>(() => {
    const mode = settings.theme === 'system' ? (scheme === 'light' ? 'light' : 'dark') : settings.theme;
    return {
      settings,
      loaded,
      colors: mode === 'light' ? light : dark,
      update: (patch) => setSettings((s) => { const n = { ...s, ...patch }; saveJSON(KEYS.settings, n); return n; }),
    };
  }, [settings, scheme, loaded]);

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const c = useContext(SettingsContext);
  if (!c) throw new Error('useSettings must be used inside <SettingsProvider>');
  return c;
}

/** Shortcut for the current colour palette. */
export const useTheme = () => useSettings().colors;
