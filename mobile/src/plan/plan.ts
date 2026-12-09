/**
 * Free plan, rewarded ads and PseudoIDE Pro in the app (version 1.1). Same rules and server as the website
 * (../js/plan.js, ../docs/monetization.md, migration 008).
 *
 * Everything is OFF unless the website's /api/config says monetization.enabled AND the database switch is on
 * (my_plan().enabled). While it is off every check says yes and nothing new is shown.
 * The real limits are enforced on the server; this file shows counts and the "watch an ad or get Pro" sheet.
 */
import { useSyncExternalStore } from 'react';

import { SITE_URL } from '@/lib/config';
import { getSupabase } from '@/lib/supabase';
import { tr } from '@/i18n';

export type Unlock = { kind: 'theme' | 'skin'; item: string; expires_at: string };
export type PlanState = {
  enabled: boolean; pro: boolean; pro_until?: string | null; pro_source?: string | null; guest?: boolean;
  limits?: Record<string, number>; used?: Record<string, number>; credits?: Record<string, number>; unlocks?: Unlock[];
};
export type LimitChoice = 'ad' | 'pro' | null;

/** Themes everyone always has (High Contrast for accessibility). Rare badge themes stay earned. */
export const FREE_THEMES = ['system', 'dark', 'light', 'midnight', 'daylight', 'contrast'];
/** Features one watched ad gives one more of. The rest are Pro only. */
export const AD_FEATURES = ['ai_help', 'ai_task', 'exam', 'mark_exam', 'class_create', 'task_create'];
export const DAILY = ['ai_help', 'ai_task', 'exam', 'mark_exam'];

let serverOn: boolean | null = null;
let state: PlanState | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

async function serverEnabled(): Promise<boolean> {
  if (serverOn !== null) return serverOn;
  try {
    const r = await fetch(`${SITE_URL}/api/config`);
    const j = r.ok ? await r.json() : null;
    serverOn = !!(j && j.monetization && j.monetization.enabled);
  } catch { return false; } // offline: ask again next time
  return serverOn;
}

/** Reloads the plan from Supabase (my_plan). Cheap; call after sign-in, an ad or a purchase. */
export async function refreshPlan(): Promise<PlanState | null> {
  if (!(await serverEnabled())) { state = null; emit(); return null; }
  const sb = await getSupabase();
  const { data: s } = sb ? await sb.auth.getSession() : { data: { session: null } };
  if (!sb || !s.session) { state = { enabled: true, pro: false, guest: true }; emit(); return state; }
  const { data, error } = await sb.rpc('my_plan');
  state = error ? null : (data as PlanState);
  emit();
  return state;
}

export const getPlan = () => state;
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
/** The plan, re-rendering when it changes (null while monetization is off). */
export const usePlan = () => useSyncExternalStore(subscribe, getPlan, getPlan);

export const planOn = (s: PlanState | null = state) => !!(serverOn && s && s.enabled);
export const isPro = (s: PlanState | null = state) => !planOn(s) || !!s?.pro;
export const limitOf = (f: string, s: PlanState | null = state) => Number(s?.limits?.[f] ?? 0);
export const creditsOf = (f: string, s: PlanState | null = state) => Number(s?.credits?.[f] ?? 0);
/** Free uses left today, or null when there's no limit (Pro, or monetization off). */
export const remainingOf = (f: string, s: PlanState | null = state) => (isPro(s) ? null : Math.max(0, limitOf(f, s) - Number(s?.used?.[f] ?? 0)));

export function themeAllowed(id: string, rare = false, s: PlanState | null = state) {
  if (isPro(s) || rare || FREE_THEMES.includes(id)) return true;
  return (s?.unlocks ?? []).some((u) => u.kind === 'theme' && u.item === id && Date.parse(u.expires_at) > Date.now());
}

/** Whole hours left on a theme unlocked by an ad (0 when none). */
export function unlockHoursLeft(id: string, s: PlanState | null = state) {
  const u = (s?.unlocks ?? []).find((x) => x.kind === 'theme' && x.item === id);
  const ms = u ? Date.parse(u.expires_at) - Date.now() : 0;
  return ms > 0 ? Math.ceil(ms / 3600000) : 0;
}

/** Headers for /api/buddy: the Supabase access token when signed in. */
export async function authHeaders(h: Record<string, string> = {}): Promise<Record<string, string>> {
  const sb = await getSupabase();
  if (!sb) return h;
  const { data } = await sb.auth.getSession();
  const t = data.session?.access_token;
  return t ? { ...h, Authorization: `Bearer ${t}` } : h;
}

// ------------------------------------------------------------------ the limit sheet (rendered by LimitSheet.tsx)
export type LimitAsk = { feature: string; message?: string; adFeature: string; resolve: (v: LimitChoice) => void };
let ask: LimitAsk | null = null;
const askSubs = new Set<() => void>();
const getAsk = () => ask;
const subscribeAsk = (f: () => void) => { askSubs.add(f); return () => { askSubs.delete(f); }; };
export const useLimitAsk = () => useSyncExternalStore(subscribeAsk, getAsk, getAsk);

/** Shows the sheet. Resolves 'ad' when an ad was watched and the reward has arrived (so try again). */
export function askLimit(feature: string, message?: string, adFeature = feature): Promise<LimitChoice> {
  if (ask) ask.resolve(null);
  return new Promise((resolve) => {
    ask = { feature, message, adFeature, resolve: (v) => { ask = null; askSubs.forEach((f) => f()); resolve(v); } };
    askSubs.forEach((f) => f());
  });
}

/** The feature in a Supabase trigger error (DETAIL plan_limit:<feature>), or null. */
export const planLimitOf = (err: { details?: string | null } | null | undefined) => {
  const m = /^plan_limit:([a-z_]+)$/.exec(String(err?.details ?? ''));
  return m ? m[1] : null;
};

/** Runs a Supabase insert; if a free plan limit stops it and the user watches an ad, runs it once more. */
export async function withPlan<T extends { error: { message: string; details?: string | null } | null }>(run: () => PromiseLike<T>): Promise<T> {
  let res = await run();
  const f = planLimitOf(res.error);
  if (f) {
    await refreshPlan();
    if ((await askLimit(f, res.error?.message)) === 'ad') res = await run();
  }
  return res;
}

/**
 * POST to the website's /api/buddy with the user's token. A 402 (free uses used up) shows the sheet and, after a
 * watched ad, sends the request once more. Returns the status and JSON like a plain fetch.
 */
export async function postBuddy<T>(body: object, timeoutMs: number): Promise<{ status: number; j: (T & { error?: string; limit?: { feature: string } }) | null }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    let status = 0, j: any = null;
    try {
      const r = await fetch(`${SITE_URL}/api/buddy`, { method: 'POST', headers: await authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(body), signal: ctrl.signal });
      status = r.status;
      j = await r.json().catch(() => null);
    } catch { status = 0; } finally { clearTimeout(timer); }
    if (status === 402 && j?.limit && attempt === 0) {
      await refreshPlan();
      if ((await askLimit(j.limit.feature)) === 'ad') continue;
    }
    if (status === 200) refreshPlan().catch(() => {});
    return { status, j };
  }
  return { status: 402, j: null };
}

/** The free plan keeps 10 programs (Pro: no limit). Shows the sheet (Pro only, no ad) and says no when full. */
export async function allowNewProgram(count: number): Promise<boolean> {
  if (!planOn() || isPro()) return true;
  const lim = limitOf('programs') || 10;
  if (count < lim) return true;
  await askLimit('programs', tr('The free plan keeps {n} programs. Delete one, or get PseudoIDE Pro for unlimited programs.', { n: String(lim) }));
  return false;
}
