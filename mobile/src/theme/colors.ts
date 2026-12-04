/**
 * App colours. They copy the website's default dark theme ("Midnight") and light theme ("Daylight")
 * from css/style.css so the app and the site feel like one product. Use `useTheme()` in components;
 * never hard-code colours in screens.
 */
export type Palette = {
  mode: 'dark' | 'light';
  bg: string; panel: string; panel2: string; line: string; line2: string;
  text: string; text2: string; muted: string;
  accent: string; accent2: string; accentSoft: string; onAccent: string;
  ok: string; okSoft: string; err: string; errSoft: string; warn: string;
  codeBg: string; keyword: string; string: string; number: string; comment: string;
};

export const dark: Palette = {
  mode: 'dark',
  bg: '#07090e', panel: '#0d1118', panel2: '#10151e', line: '#1b2230', line2: '#263044',
  text: '#e7eaf2', text2: '#aab2c5', muted: '#6b7489',
  accent: '#8b7bff', accent2: '#22d3ee', accentSoft: 'rgba(139,123,255,0.14)', onAccent: '#ffffff',
  ok: '#34d399', okSoft: 'rgba(52,211,153,0.12)', err: '#ff6b81', errSoft: 'rgba(255,107,129,0.12)', warn: '#fbbf24',
  codeBg: '#0a0d13', keyword: '#c4b5fd', string: '#86efac', number: '#fda4af', comment: '#6b7489',
};

export const light: Palette = {
  mode: 'light',
  bg: '#f4f5fa', panel: '#ffffff', panel2: '#fbfbfe', line: '#e3e6ef', line2: '#d4d9e6',
  text: '#171a24', text2: '#4a5268', muted: '#8a92a6',
  accent: '#6d5cf6', accent2: '#0891b2', accentSoft: 'rgba(109,92,246,0.10)', onAccent: '#ffffff',
  ok: '#059669', okSoft: 'rgba(5,150,105,0.10)', err: '#e11d48', errSoft: 'rgba(225,29,72,0.08)', warn: '#d97706',
  codeBg: '#ffffff', keyword: '#6d28d9', string: '#047857', number: '#be123c', comment: '#8a92a6',
};

export const MONO = 'monospace';
