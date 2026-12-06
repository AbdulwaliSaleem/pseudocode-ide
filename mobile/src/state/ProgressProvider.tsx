/**
 * Badges and progress, the same as the website's (js/app.js "badges" section). Read with `useProgress()`.
 *
 * - The badge list is generated from js/app.js (src/engine/generated/badges.ts); rare themes unlock with a badge.
 * - Progress belongs to whoever uses the app: a guest (saved on the phone) or a signed-in account (saved in Supabase
 *   table `user_progress`, with a copy on the phone). Every account starts from zero, like the website, and signing
 *   in on the website and the app shows the same badges.
 * - Data shape must stay identical to the website's: { counts, badges: { id: time }, days: ['Y-M-D'], themes: [id] }.
 * - Every badge can be earned in the app too: the features call `run`, `bump` or the exam hooks with the same
 *   counter names as the website.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { BADGES, type Badge } from '@/engine/generated/badges';
import { track } from '@/lib/analytics';
import { getSupabase } from '@/lib/supabase';
import { loadJSON, saveJSON } from '@/lib/storage';
import { useAuth } from '@/state/AuthProvider';
import { useSettings } from '@/state/SettingsProvider';
import { THEMES } from '@/theme/colors';

export type Progress = { counts: Record<string, number>; badges: Record<string, number>; days: string[]; themes: string[] };
const blank = (): Progress => ({ counts: {}, badges: {}, days: [], themes: [] });
const storageKey = (uid: string | null) => 'pseudoide.progress.v1' + (uid ? ':' + uid : '');

export const badgeValue = (p: Progress, b: Badge) =>
  b.count === 'days' ? p.days.length : b.count === 'themes' ? p.themes.length : p.counts[b.count] || 0;
/** Badges that can only be earned on the website for now (none since the app matched the website). */
export const WEB_ONLY = new Set<string>([]);

type Ctx = {
  progress: Progress;
  /** After every run: ok = no errors. */
  run: (ok: boolean) => void;
  /** Adds to a counter (same names as the website's Badges.bump: allpass, steps, flows, practice, marked, handins). */
  bump: (key: string, n?: number) => void;
  unlocked: (themeId: string) => boolean;
  lockHint: (themeId: string) => string;
  /** The last badge earned (for the "Badge earned" banner); cleared with `dismiss`. */
  earned: Badge | null;
  dismiss: () => void;
};
const ProgressContext = createContext<Ctx | null>(null);

export function ProgressProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  const { settings, update, themeId } = useSettings();
  const uid = session?.user.id ?? null;
  const [state, setState] = useState<{ owner: string | null; p: Progress; loaded: boolean }>({ owner: null, p: blank(), loaded: false });
  const [queue, setQueue] = useState<Badge[]>([]);
  const pRef = useRef<Progress>(blank());
  const ownerRef = useRef<string | null>(null);
  const lastFailed = useRef(false);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Load whenever the person using the app changes (sign in / sign out).
  useEffect(() => {
    let cancelled = false;
    clearTimeout(syncTimer.current);
    ownerRef.current = uid;
    lastFailed.current = false;
    (async () => {
      let p = { ...blank(), ...(await loadJSON<Partial<Progress>>(storageKey(uid), {})) };
      if (uid) {
        const sb = await getSupabase();
        if (sb) {
          const r = await sb.from('user_progress').select('data').eq('user_id', uid).maybeSingle();
          if (!r.error) {
            if (r.data?.data) p = { ...blank(), ...(r.data.data as Partial<Progress>) };
            else if (Object.keys(p.badges).length) await sb.from('user_progress').upsert({ user_id: uid, data: p, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
          }
        }
      }
      if (cancelled) return;
      saveJSON(storageKey(uid), p);
      pRef.current = p;
      setState({ owner: uid, p, loaded: true });
    })();
    return () => { cancelled = true; };
  }, [uid]);

  const commit = useCallback((p: Progress) => {
    const fresh: Badge[] = [];
    for (const b of BADGES) if (!p.badges[b.id] && badgeValue(p, b) >= b.need) { p.badges[b.id] = Date.now(); fresh.push(b); }
    pRef.current = p;
    const owner = ownerRef.current;
    setState((s) => ({ ...s, p: { ...p } }));
    saveJSON(storageKey(owner), p);
    if (owner) {
      clearTimeout(syncTimer.current);
      syncTimer.current = setTimeout(async () => {
        if (ownerRef.current !== owner) return;
        const sb = await getSupabase();
        await sb?.from('user_progress').upsert({ user_id: owner, data: pRef.current, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
      }, 1200);
    }
    if (fresh.length) setQueue((q) => [...q, ...fresh]);
  }, []);

  const run = useCallback((ok: boolean) => {
    const p = { ...pRef.current, counts: { ...pRef.current.counts }, days: [...pRef.current.days] };
    const d = new Date(), day = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
    if (!p.days.includes(day)) { p.days.push(day); if (p.days.length > 40) p.days.shift(); }
    if (d.getHours() < 5) p.counts.night = (p.counts.night || 0) + 1;
    if (ok) { p.counts.runs = (p.counts.runs || 0) + 1; if (lastFailed.current) p.counts.fixes = (p.counts.fixes || 0) + 1; }
    lastFailed.current = !ok;
    track('run');
    commit(p);
  }, [commit]);

  const bump = useCallback((key: string, n = 1) => {
    track(key);
    commit({ ...pRef.current, counts: { ...pRef.current.counts, [key]: (pRef.current.counts[key] || 0) + n } });
  }, [commit]);

  const unlocked = useCallback((id: string) => {
    const t = THEMES.find((x) => x.id === id);
    return !t || !t.rare || !t.unlock || !!state.p.badges[t.unlock];
  }, [state.p]);

  const lockHint = useCallback((id: string) => {
    const t = THEMES.find((x) => x.id === id);
    const b = t?.unlock ? BADGES.find((x) => x.id === t.unlock) : undefined;
    return b ? `Earn the "${b.name}" badge to unlock: ${b.desc.charAt(0).toLowerCase() + b.desc.slice(1)}.` : 'Locked';
  }, []);

  // Count the theme in use for the Explorer badge, and leave a rare theme that this person hasn't unlocked.
  useEffect(() => {
    if (!state.loaded) return;
    if (!unlocked(themeId)) { update({ theme: 'system' }); return; }
    if (!pRef.current.themes.includes(themeId)) commit({ ...pRef.current, themes: [...pRef.current.themes, themeId] });
  }, [state.loaded, themeId, unlocked, update, commit, settings.theme]);

  const value = useMemo<Ctx>(() => ({
    progress: state.p, run, bump, unlocked, lockHint,
    earned: queue[0] ?? null,
    dismiss: () => setQueue((q) => q.slice(1)),
  }), [state.p, run, bump, unlocked, lockHint, queue]);

  return <ProgressContext.Provider value={value}>{children}</ProgressContext.Provider>;
}

export function useProgress() {
  const c = useContext(ProgressContext);
  if (!c) throw new Error('useProgress must be used inside <ProgressProvider>');
  return c;
}
