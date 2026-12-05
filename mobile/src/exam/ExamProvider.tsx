/**
 * Exam mode: a timed Paper 2 style question written by the AI (short: about 6 marks, 12 minutes; long: 15 marks,
 * 30 minutes). The tests stay hidden until the answer is submitted; then it is run on them and marked by the AI.
 * Phone version of js/app.js `Exam`. The running exam is saved, so it survives closing the app; time keeps going.
 * The answer is an ordinary program whose `task.exam` is true (see src/practice/types.ts).
 */
import { router } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { useEngine } from '@/engine/EngineProvider';
import { runCase, splitInput } from '@/engine/runCase';
import { loadJSON, saveJSON } from '@/lib/storage';
import { requestTask } from '@/practice/api';
import { slugName } from '@/practice/types';
import { usePractice } from '@/practice/usePractice';
import { usePrograms } from '@/state/ProgramsProvider';
import { useProgress } from '@/state/ProgressProvider';
import { useSettings } from '@/state/SettingsProvider';

const KEY = 'pseudoide.exam.v1';
export const LENGTHS = {
  short: { mins: 12, label: 'Short', sub: 'about 6 marks · 12 minutes' },
  long: { mins: 30, label: 'Long', sub: '15 marks · 30 minutes, like the last question of Paper 2' },
} as const;
export type ExamSize = keyof typeof LENGTHS;
export type ExamState = { programId: string; title: string; size: ExamSize; startedAt: number; endsAt: number };

export const fmtClock = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

type Ctx = {
  exam: ExamState | null;
  busy: boolean;
  start: (topic: string, size: ExamSize) => Promise<void>;
  submit: (auto?: boolean) => Promise<void>;
  quit: () => void;
};
const ExamContext = createContext<Ctx | null>(null);

export function ExamProvider({ children }: { children: React.ReactNode }) {
  const engine = useEngine();
  const { programs, create, update, files } = usePrograms();
  const { settings } = useSettings();
  const { bump } = useProgress();
  const { markPractice } = usePractice();
  const [exam, setExam] = useState<ExamState | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  useEffect(() => { loadJSON<ExamState | null>(KEY, null).then(setExam); }, []);
  const save = (s: ExamState | null) => { setExam(s); saveJSON(KEY, s); };

  const start = useCallback(async (topic: string, size: ExamSize) => {
    const task = await requestTask({ mode: 'practice', topic, size, exam: true });
    if (!task.markScheme?.length) throw new Error("Couldn't make the exam question. Please try again.");
    // Expected outputs for the hidden tests come from running the model answer.
    const tests: { name: string; input: string; expected: string }[] = [];
    for (const t of task.tests ?? []) {
      let expected = t.expected || '';
      if (task.solution) {
        const m = await runCase(engine, { code: task.solution, stdin: splitInput(t.input), files, strict: settings.strict, ms: 5000 });
        if (m.ok && !m.tle) expected = m.out;
      }
      tests.push({ name: t.name, input: t.input, expected });
    }
    const marks = task.markScheme.reduce((a, m) => a + m.marks, 0);
    const p = create({
      name: `${slugName(task.title)}-exam.pseudo`,
      code: task.starter?.trim() ? task.starter : '// Write your answer here\n',
      tests: [],
      task: { ...task, marks, tests, exam: true, msOfficial: false },
    });
    const now = Date.now();
    save({ programId: p.id, title: task.title, size, startedAt: now, endsAt: now + LENGTHS[size].mins * 60000 });
  }, [engine, files, settings.strict, create]);

  const submit = useCallback(async (auto = false) => {
    if (!exam || busyRef.current) return;
    const p = programs.find((x) => x.id === exam.programId);
    if (!p) { save(null); return; }
    busyRef.current = true;
    setBusy(true);
    try {
      const used = Math.min(Date.now(), exam.endsAt) - exam.startedAt;
      const r = await markPractice(p, { heading: 'Exam result', meta: `time used ${fmtClock(used)} of ${LENGTHS[exam.size].mins}:00`, withSolution: true });
      bump('exams');
      if (r.outOf && r.score / r.outOf >= 0.8) bump('distinctions');
      if (exam.size === 'long' && r.outOf && r.score >= r.outOf) bump('perfect');
      save(null);
      router.push('/question');
    } catch (e) {
      Alert.alert(auto ? "Time's up, but marking failed" : 'Marking failed', `${(e as Error).message} Your answer is safe: tap Submit to try again.`);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [exam, programs, markPractice, bump]);

  const quit = useCallback(() => {
    if (!exam) return;
    const p = programs.find((x) => x.id === exam.programId);
    save(null);
    // The question and answer stay, as an ordinary practice question (no time limit, can be marked later).
    if (p?.task) update(p.id, { task: { ...p.task, exam: false } });
  }, [exam, programs, update]);

  // Time's up: submit on its own (also right away if the time ran out while the app was closed).
  const submitRef = useRef(submit);
  useEffect(() => { submitRef.current = submit; }, [submit]);
  useEffect(() => {
    if (!exam) return;
    const t = setTimeout(() => submitRef.current(true), Math.max(0, exam.endsAt - Date.now()));
    return () => clearTimeout(t);
  }, [exam]);

  const value = useMemo(() => ({ exam, busy, start, submit, quit }), [exam, busy, start, submit, quit]);
  return <ExamContext.Provider value={value}>{children}</ExamContext.Provider>;
}

export function useExam() {
  const c = useContext(ExamContext);
  if (!c) throw new Error('useExam must be used inside <ExamProvider>');
  return c;
}
