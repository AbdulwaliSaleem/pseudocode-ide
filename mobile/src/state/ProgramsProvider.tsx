/**
 * Saved programs (like the website's tabs) and the virtual files programs can read/write.
 * Everything is stored on the phone with AsyncStorage. When signed in, ProgramBackup.tsx also backs the list up to
 * the account (Supabase `user_programs`), using `deleted` (tombstones) and `replaceAll` from here.
 */
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { EXAMPLES } from '@/engine/generated/examples';
import { KEYS, loadJSON, saveJSON } from '@/lib/storage';
import type { TestCase } from '@/tests/types';
import type { Task } from '@/practice/types';

export type Program = { id: string; name: string; code: string; input: string; updatedAt: number; tests?: TestCase[];
  /** A practice question this program answers (from the Buddy tab). */
  task?: Task };

type Ctx = {
  loaded: boolean;
  programs: Program[];
  current: Program | null;
  files: Record<string, string>;
  open: (id: string) => void;
  create: (init?: Partial<Pick<Program, 'name' | 'code' | 'input' | 'tests' | 'task'>>) => Program;
  update: (id: string, patch: Partial<Pick<Program, 'name' | 'code' | 'input' | 'tests' | 'task'>>) => void;
  remove: (id: string) => void;
  /** Deletes several programs at once (Programs tab → Select). */
  removeMany: (ids: string[]) => void;
  setFiles: (files: Record<string, string>) => void;
  /** id → time, for programs deleted on this phone (so a backup doesn't bring them back). */
  deleted: Record<string, number>;
  /** Swaps in a merged list (from the account backup). Keeps the open program if it still exists. */
  replaceAll: (programs: Program[], deleted: Record<string, number>, files: Record<string, string>) => void;
};

const ProgramsContext = createContext<Ctx | null>(null);
const DELETED_KEY = 'pseudoide.programs.deleted.v1';
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const welcome = () => EXAMPLES.find((e) => e.id === 'welcome') ?? EXAMPLES[0];
function welcomeProgram(): Program {
  const w = welcome();
  return { id: newId(), name: 'main.pseudo', code: w.code, input: w.input ?? '', updatedAt: Date.now() };
}
/** The untouched starter program a new install makes (dropped when an account backup brings real programs). */
export const isUntouchedWelcome = (p: Program) => p.name === 'main.pseudo' && p.code === welcome().code && !p.task && !p.tests?.length;

export function ProgramsProvider({ children }: { children: React.ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [files, setFilesState] = useState<Record<string, string>>({});
  const [deleted, setDeleted] = useState<Record<string, number>>({});
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    (async () => {
      let list = await loadJSON<Program[]>(KEYS.programs, []);
      if (!list.length) list = [welcomeProgram()];
      const cur = await loadJSON<string | null>(KEYS.currentProgram, null);
      setPrograms(list);
      setCurrentId(list.some((p) => p.id === cur) ? cur : list[0].id);
      setFilesState(await loadJSON<Record<string, string>>(KEYS.files, {}));
      setDeleted(await loadJSON<Record<string, number>>(DELETED_KEY, {}));
      setLoaded(true);
    })();
  }, []);

  // Typing saves often, so writes are debounced.
  useEffect(() => {
    if (!loaded) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => saveJSON(KEYS.programs, programs), 400);
  }, [programs, loaded]);
  useEffect(() => { if (loaded && currentId) saveJSON(KEYS.currentProgram, currentId); }, [currentId, loaded]);

  const open = useCallback((id: string) => setCurrentId(id), []);

  const create = useCallback((init?: Partial<Pick<Program, 'name' | 'code' | 'input' | 'tests' | 'task'>>) => {
    const p: Program = { id: newId(), name: init?.name ?? 'untitled.pseudo', code: init?.code ?? '', input: init?.input ?? '', updatedAt: Date.now(), tests: init?.tests ?? [], task: init?.task };
    setPrograms((list) => [p, ...list]);
    setCurrentId(p.id);
    return p;
  }, []);

  const update = useCallback((id: string, patch: Partial<Pick<Program, 'name' | 'code' | 'input' | 'tests' | 'task'>>) => {
    setPrograms((list) => list.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)));
  }, []);

  const removeMany = useCallback((ids: string[]) => {
    if (!ids.length) return;
    const gone = new Set(ids);
    setDeleted((d) => { const n = { ...d }; const now = Date.now(); ids.forEach((id) => { n[id] = now; }); saveJSON(DELETED_KEY, n); return n; });
    setPrograms((list) => {
      let next = list.filter((p) => !gone.has(p.id));
      if (!next.length) next = [welcomeProgram()];
      setCurrentId((cur) => (!next.some((p) => p.id === cur) ? next[0].id : cur));
      return next;
    });
  }, []);
  const remove = useCallback((id: string) => removeMany([id]), [removeMany]);

  const setFiles = useCallback((f: Record<string, string>) => { setFilesState(f); saveJSON(KEYS.files, f); }, []);

  const replaceAll = useCallback((list: Program[], del: Record<string, number>, f: Record<string, string>) => {
    const next = list.length ? list : [welcomeProgram()];
    setPrograms(next);
    setCurrentId((cur) => (next.some((p) => p.id === cur) ? cur : next[0].id));
    setDeleted(del); saveJSON(DELETED_KEY, del);
    setFilesState(f); saveJSON(KEYS.files, f);
  }, []);

  const value = useMemo<Ctx>(() => ({
    loaded, programs, files, open, create, update, remove, removeMany, setFiles, deleted, replaceAll,
    current: programs.find((p) => p.id === currentId) ?? null,
  }), [loaded, programs, currentId, files, open, create, update, remove, removeMany, setFiles, deleted, replaceAll]);

  return <ProgramsContext.Provider value={value}>{children}</ProgramsContext.Provider>;
}

export function usePrograms() {
  const c = useContext(ProgramsContext);
  if (!c) throw new Error('usePrograms must be used inside <ProgramsProvider>');
  return c;
}
