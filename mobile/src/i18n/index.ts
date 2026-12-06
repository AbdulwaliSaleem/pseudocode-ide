/**
 * App language: English (default) or Urdu (اردو). Settings → Language; 'system' follows the phone.
 *
 * - Strings are keyed by their English text: `t('Run')`. A missing Urdu entry falls back to English, so a new
 *   string never breaks; add its Urdu to `ur.ts` when you can.
 * - Placeholders: `t('{n} of {total} badges earned', { n: 3, total: 14 })`.
 * - In components use `useT()` (re-renders when the language changes). Outside components (alerts, notifications)
 *   use `tr()`, which reads the language last set by SettingsProvider.
 * - Pseudocode, the compiler's error messages and the syntax guide stay in English: Cambridge papers are in English.
 * - The layout is not mirrored (code always reads left to right); Urdu text is right-aligned with `rtlText`.
 */
import { useCallback } from 'react';

import { useSettings } from '@/state/SettingsProvider';

import { UR } from './ur';

export type Lang = 'en' | 'ur';
let current: Lang = 'en';
export const setLang = (l: Lang) => { current = l; };
export const getLang = () => current;

export function translate(lang: Lang, s: string, vars?: Record<string, string | number>): string {
  let out = lang === 'ur' ? UR[s] ?? s : s;
  if (vars) for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v));
  return out;
}

export const tr = (s: string, vars?: Record<string, string | number>) => translate(current, s, vars);

export function useT() {
  const { lang } = useSettings();
  return useCallback((s: string, vars?: Record<string, string | number>) => translate(lang, s, vars), [lang]);
}

/** Style for paragraphs of translated text, so Urdu lines start on the right. */
export function useRtlText() {
  const { lang } = useSettings();
  return lang === 'ur' ? ({ textAlign: 'right', writingDirection: 'rtl' } as const) : undefined;
}
