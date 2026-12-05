/**
 * App colours. Text colours are checked against WCAG AA (4.5:1 for normal text) on panel/code backgrounds;
 * re-check with a contrast tool if you change them (see docs/ACCESSIBILITY.md).
 * They copy the website's default dark theme ("Midnight") and light theme ("Daylight")
 * from css/style.css so the app and the site feel like one product. Use `useTheme()` in components;
 * never hard-code colours in screens.
 */
import { WEB_THEMES, type WebTheme } from '@/engine/generated/themes';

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

// ----- website themes
// Every theme from the website (js/themes.js, copied by scripts/sync-engine.js) becomes an app palette.
// Midnight and Daylight use the hand-tuned `dark` / `light` palettes above. For the others, any text colour
// that would fail WCAG AA (4.5:1) on the code background is nudged towards the theme's text colour until it
// passes, so every theme stays readable (see docs/ACCESSIBILITY.md).

type RGB = [number, number, number];
const hexToRgb = (h: string): RGB => {
  const x = h.replace('#', '').slice(0, 6);
  return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)) as RGB;
};
const rgbToHex = (c: RGB) => '#' + c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
const lum = (h: string) => {
  const [r, g, b] = hexToRgb(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const mix = (a: string, b: string, t: number) => { const A = hexToRgb(a), B = hexToRgb(b); return rgbToHex([0, 1, 2].map((i) => A[i] + (B[i] - A[i]) * t) as RGB); };
/** Moves `fg` towards `toward` until it reaches `min` contrast on every background in `bgs`. */
const readable = (fg: string, bgs: string[], toward: string, min = 4.5) => {
  let c = fg;
  for (let t = 0.05; t <= 1 && bgs.some((bg) => contrast(c, bg) < min); t += 0.05) c = mix(fg, toward, t);
  return c;
};
const alpha = (h: string, a: number) => { const [r, g, b] = hexToRgb(h); return `rgba(${r},${g},${b},${a})`; };

/** rare themes are locked until the badge `unlock` is earned (same as the website). */
export type ThemeInfo = { id: string; name: string; tag: string; mode: 'dark' | 'light'; rare: boolean; unlock: string | null; palette: Palette };

function fromWeb(t: WebTheme): Palette {
  if (t.id === 'midnight') return dark;
  if (t.id === 'daylight') return light;
  const u = t.ui, isDark = t.mode === 'dark';
  const codeBg = mix(u.bg, u.panel, 0.5);
  const bgs = [codeBg, u.panel];
  const towardText = isDark ? '#ffffff' : '#000000';
  const fix = (c: string) => readable(c, bgs, towardText);
  const syntax = Object.fromEntries(
    (Object.keys(dark.syntax) as TokenKind[]).map((k) => [k, fix(t.syntax[k] ?? u.text)]),
  ) as Record<TokenKind, string>;
  // Filled buttons: the accent, darkened (or lightened, for dark onAccent text) until onAccent text on it passes AA.
  const accentBtn = readable(u.accent, [u.onAccent], lum(u.onAccent) > 0.5 ? '#000000' : '#ffffff');
  return {
    mode: t.mode,
    bg: u.bg, panel: u.panel, panel2: u.panel2, line: u.line, line2: u.line2,
    text: u.text, text2: fix(u.text2), muted: fix(u.muted),
    accent: fix(u.accent), accent2: fix(u.accent2), accentSoft: alpha(u.accent, isDark ? 0.14 : 0.1), onAccent: u.onAccent,
    accentBtn,
    ok: fix(u.ok), okSoft: alpha(u.ok, 0.12), err: fix(u.err), errSoft: alpha(u.err, 0.12), warn: fix(u.warn),
    codeBg, gutter: fix(u.muted), lineHighlight: u.lineHi,
    syntax,
  };
}

export const THEMES: ThemeInfo[] = WEB_THEMES.map((t) => ({ id: t.id, name: t.name, tag: t.tag, mode: t.mode, rare: t.rare, unlock: t.unlock, palette: fromWeb(t) }));

/** Settings value → palette. 'system' follows the phone; 'dark'/'light' are the old values (Midnight/Daylight). */
export function paletteFor(theme: string, scheme: 'light' | 'dark' | null | undefined): Palette {
  if (theme === 'system') return scheme === 'light' ? light : dark;
  if (theme === 'dark') return dark;
  if (theme === 'light') return light;
  return THEMES.find((t) => t.id === theme)?.palette ?? dark;
}
