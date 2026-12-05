/**
 * App colours. Text colours are checked against WCAG AA (4.5:1 for normal text) on panel/code backgrounds;
 * re-check with a contrast tool if you change them (see docs/ACCESSIBILITY.md).
 * They copy the website's default dark theme ("Midnight") and light theme ("Daylight")
 * from css/style.css so the app and the site feel like one product. Use `useTheme()` in components;
 * never hard-code colours in screens.
 */
export type Palette = {
  mode: 'dark' | 'light';
  bg: string; panel: string; panel2: string; line: string; line2: string;
  text: string; text2: string; muted: string;
  accent: string; accent2: string; accentSoft: string; onAccent: string;
  /** Background for filled buttons: darker than `accent` so white text passes WCAG AA (4.5:1). */
  accentBtn: string;
  ok: string; okSoft: string; err: string; errSoft: string; warn: string;
  codeBg: string; gutter: string; lineHighlight: string;
  /** Syntax colours, copied from the website's Midnight / Daylight themes (js/themes.js `syntax`). */
  syntax: Record<TokenKind, string>;
};

export type TokenKind = 'kw' | 'io' | 'op' | 'ty' | 'fn' | 'num' | 'str' | 'com' | 'as' | 'id' | 'delim';

export const dark: Palette = {
  mode: 'dark',
  bg: '#07090e', panel: '#0d1118', panel2: '#10151e', line: '#1b2230', line2: '#263044',
  text: '#e7eaf2', text2: '#aab2c5', muted: '#848da4',
  accent: '#8b7bff', accent2: '#22d3ee', accentSoft: 'rgba(139,123,255,0.14)', onAccent: '#ffffff', accentBtn: '#6352e8',
  ok: '#34d399', okSoft: 'rgba(52,211,153,0.12)', err: '#ff6b81', errSoft: 'rgba(255,107,129,0.12)', warn: '#fbbf24',
  codeBg: '#0a0d13', gutter: '#717a93', lineHighlight: 'rgba(139,123,255,0.08)',
  syntax: { kw: '#c792ea', io: '#82aaff', op: '#89ddff', ty: '#ffcb6b', fn: '#82aaff', num: '#f78c6c', str: '#c3e88d', com: '#7d879e', as: '#ff5c8a', id: '#e7eaf2', delim: '#8b93a7' },
};

export const light: Palette = {
  mode: 'light',
  bg: '#f4f5fa', panel: '#ffffff', panel2: '#fbfbfe', line: '#e3e6ef', line2: '#d4d9e6',
  text: '#171a24', text2: '#4a5268', muted: '#6b7280',
  accent: '#6d5cf6', accent2: '#0891b2', accentSoft: 'rgba(109,92,246,0.10)', onAccent: '#ffffff', accentBtn: '#6352e8',
  ok: '#059669', okSoft: 'rgba(5,150,105,0.10)', err: '#e11d48', errSoft: 'rgba(225,29,72,0.08)', warn: '#d97706',
  codeBg: '#ffffff', gutter: '#6b7280', lineHighlight: 'rgba(109,92,246,0.06)',
  syntax: { kw: '#7c3aed', io: '#2563eb', op: '#0e7490', ty: '#b45309', fn: '#2563eb', num: '#c2410c', str: '#15803d', com: '#64748b', as: '#db2777', id: '#171a24', delim: '#64748b' },
};

export const MONO = 'monospace';
