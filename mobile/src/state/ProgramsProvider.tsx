/**
 * Saved programs (like the website's tabs) and the virtual files programs can read/write.
 * Everything is stored on the phone with AsyncStorage; nothing is uploaded.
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
  setFiles: (files: Record<string, string>) => void;
};

const ProgramsContext = createContext<Ctx | null>(null);
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function welcomeProgram(): Program {
  const w = EXAMPLES.find((e) => e.id === 'welcome') ?? EXAMPLES[0];
  return { id: newId(), name: 'main.pseudo', code: w.code, input: w.input ?? '', updatedAt: Date.now() };
}

export function ProgramsProvider({ children }: { children: React.ReactNode }) {
  const [loaded, setLoaded] = useState(false);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [files, setFilesState] = useState<Record<string, string>>({});
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    (async () => {
      let list = await loadJSON<Program[]>(KEYS.programs, []);
      if (!list.length) list = [welcomeProgram()];
      const cur = await loadJSON<string | null>(KEYS.currentProgram, null);
      setPrograms(list);
      setCurrentId(list.some((p) => p.id === cur) ? cur : list[0].id);
      setFilesState(await loadJSON<Record<string, string>>(KEYS.files, {}));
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

  const remove = useCallback((id: string) => {
    setPrograms((list) => {
      let next = list.filter((p) => p.id !== id);
      if (!next.length) next = [welcomeProgram()];
      setCurrentId((cur) => (cur === id || !next.some((p) => p.id === cur) ? next[0].id : cur));
      return next;
    });
  }, []);

  const setFiles = useCallback((f: Record<string, string>) => { setFilesState(f); saveJSON(KEYS.files, f); }, []);

  const value = useMemo<Ctx>(() => ({
    loaded, programs, files, open, create, update, remove, setFiles,
    current: programs.find((p) => p.id === currentId) ?? null,
  }), [loaded, programs, currentId, files, open, create, update, remove, setFiles]);

  return <ProgramsContext.Provider value={value}>{children}</ProgramsContext.Provider>;
}

export function usePrograms() {
  const c = useContext(ProgramsContext);
  if (!c) throw new Error('usePrograms must be used inside <ProgramsProvider>');
  return c;
}
