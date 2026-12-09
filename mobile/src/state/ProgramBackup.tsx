/**
 * Backs the phone's programs (and their files) up to the signed-in account: Supabase table `user_programs`
 * (migration 005), one JSON row per user. On sign-in (and "Back up now") the two copies are merged with
 * src/lib/programMerge.ts; after that, changes are uploaded a few seconds after typing stops.
 * Programs always stay on the phone too, so the app works offline and signed out. Off switch: Settings → backup.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { mergeBackups, sameBackup, type Backup } from '@/lib/programMerge';
import { getSupabase } from '@/lib/supabase';
import { planLimitOf } from '@/plan/plan';
import { useAuth } from '@/state/AuthProvider';
import { isUntouchedWelcome, usePrograms, type Program } from '@/state/ProgramsProvider';
import { useSettings } from '@/state/SettingsProvider';

/** 'tooMany': the free plan backs up at most 10 programs (migration 008; Pro has no limit). */
export type BackupState = 'off' | 'syncing' | 'ok' | 'error' | 'tooBig' | 'tooMany';
type Ctx = { state: BackupState; at: number | null; syncNow: () => void };
const BackupContext = createContext<Ctx>({ state: 'off', at: null, syncNow: () => {} });

/** The row must stay under 4 MB (a check in the table); leave room. */
const MAX_CHARS = 3_500_000;
const PUSH_DELAY = 2500;

export function ProgramBackupProvider({ children }: { children: React.ReactNode }) {
  const { session } = useAuth();
  const { settings } = useSettings();
  const { loaded, programs, deleted, files, replaceAll } = usePrograms();
  const uid = session?.user.id ?? null;
  const on = !!uid && settings.backup && loaded;

  const [status, setStatus] = useState<{ state: BackupState; at: number | null }>({ state: 'syncing', at: null });
  const localRef = useRef<Backup<Program>>({ v: 1, programs, deleted, files });
  const syncedFor = useRef<string | null>(null);
  const lastSent = useRef<Backup<Program> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [nonce, setNonce] = useState(0);

  useEffect(() => { localRef.current = { v: 1, programs, deleted, files }; }, [programs, deleted, files]);

  const push = useCallback(async (owner: string, data: Backup<Program>) => {
    const sb = await getSupabase();
    if (!sb) { setStatus((s) => ({ ...s, state: 'error' })); return false; }
    if (JSON.stringify(data).length > MAX_CHARS) { setStatus((s) => ({ ...s, state: 'tooBig' })); return false; }
    const { error } = await sb.from('user_programs').upsert({ user_id: owner, data, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) { setStatus((s) => ({ ...s, state: planLimitOf(error) === 'programs' ? 'tooMany' : 'error' })); return false; }
    lastSent.current = data;
    setStatus({ state: 'ok', at: Date.now() });
    return true;
  }, []);

  // Full sync: on sign-in, when switched on, and on "Back up now".
  useEffect(() => {
    syncedFor.current = null;
    clearTimeout(timer.current);
    if (!on || !uid) return;
    let live = true;
    (async () => {
      const sb = await getSupabase();
      if (!live) return;
      setStatus((s) => ({ ...s, state: 'syncing' }));
      if (!sb) { setStatus((s) => ({ ...s, state: 'error' })); return; }
      const r = await sb.from('user_programs').select('data').eq('user_id', uid).maybeSingle();
      if (!live) return;
      if (r.error) { setStatus((s) => ({ ...s, state: 'error' })); return; }
      const remote = (r.data?.data ?? null) as Partial<Backup<Program>> | null;
      let local = localRef.current;
      if (remote?.programs?.length) local = { ...local, programs: local.programs.filter((p) => !isUntouchedWelcome(p)) };
      const merged = mergeBackups(local, remote, Date.now());
      if (!sameBackup(merged, localRef.current)) replaceAll(merged.programs, merged.deleted, merged.files);
      syncedFor.current = uid;
      const remoteFull: Backup = { v: 1, programs: remote?.programs ?? [], deleted: remote?.deleted ?? {}, files: remote?.files ?? {} };
      if (!remote || !sameBackup(merged, remoteFull)) await push(uid, merged);
      else { lastSent.current = merged; setStatus({ state: 'ok', at: Date.now() }); }
    })();
    return () => { live = false; };
  }, [on, uid, nonce, replaceAll, push]);

  // After the first sync: upload changes a few seconds after the last edit.
  useEffect(() => {
    if (!on || !uid || syncedFor.current !== uid) return;
    const data: Backup<Program> = { v: 1, programs, deleted, files };
    if (lastSent.current && sameBackup(data, lastSent.current)) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { if (syncedFor.current === uid) push(uid, data); }, PUSH_DELAY);
  }, [on, uid, programs, deleted, files, push]);

  const syncNow = useCallback(() => setNonce((n) => n + 1), []);
  const value = useMemo<Ctx>(() => ({ state: on ? status.state : 'off', at: status.at, syncNow }), [on, status, syncNow]);
  return <BackupContext.Provider value={value}>{children}</BackupContext.Provider>;
}

export const useProgramBackup = () => useContext(BackupContext);
