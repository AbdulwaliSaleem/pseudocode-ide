/**
 * Hand in a classroom task: run the answer on the task's tests, mark it with the AI when the teacher gave a mark
 * scheme, and save it in `submissions` (one row per student and task; handing in again updates it).
 * Same as js/classroom.js `handIn`.
 */
import { useCallback } from 'react';

import { useEngine } from '@/engine/EngineProvider';
import { runCase, splitInput } from '@/engine/runCase';
import { usePractice } from '@/practice/usePractice';
import { useAuth } from '@/state/AuthProvider';
import { usePrograms, type Program } from '@/state/ProgramsProvider';
import { useProgress } from '@/state/ProgressProvider';
import { useSettings } from '@/state/SettingsProvider';
import { normOut } from '@/tests/types';

import { cancelDueReminder } from '@/lib/reminders';

import { handInRow } from './api';
import { tr } from '@/i18n';

export function useHandIn() {
  const engine = useEngine();
  const { session } = useAuth();
  const { files } = usePrograms();
  const { settings } = useSettings();
  const { markPractice } = usePractice();
  const { bump } = useProgress();

  return useCallback(async (p: Program, onStep?: (s: string) => void) => {
    const t = p.task;
    if (!t?.assignmentId) throw new Error(tr('This program is not a class task.'));
    if (!session) throw new Error(tr('Sign in on the Account tab first.'));
    if (!p.code.trim() || /^\s*(\/\/[^\n]*\s*)*$/.test(p.code)) throw new Error(tr('Write your answer first.'));
    onStep?.('Checking…');
    const results: { name: string; pass: boolean; got: string }[] = [];
    for (const x of t.tests ?? []) {
      const m = await runCase(engine, { code: p.code, stdin: splitInput(x.input), files, strict: settings.strict, ms: 5000 });
      results.push({ name: x.name, pass: m.ok && !m.tle && normOut(m.out) === normOut(x.expected), got: m.tle ? '(took too long)' : !m.ok ? `(error: ${m.error?.message ?? 'error'})` : m.out.slice(0, 2000) });
    }
    const passed = results.filter((r) => r.pass).length;
    let score: number | null = null, outOf: number | null = null;
    if (t.markScheme?.length) {
      onStep?.('Marking…');
      try {
        const m = await markPractice(p, { heading: 'Marked answer', footer: "Marked by AI against your teacher's mark scheme. Your teacher has the final say." });
        score = m.score; outOf = m.outOf;
      } catch { /* hand in without a mark, like the website when the AI is off */ }
    }
    await handInRow({ assignment_id: t.assignmentId, student_id: session.user.id, code: p.code, passed, total: results.length, results, score, out_of: outOf });
    bump('handins');
    cancelDueReminder(t.assignmentId);
    return { passed, total: results.length, score, outOf };
  }, [engine, session, files, settings.strict, markPractice, bump]);
}
