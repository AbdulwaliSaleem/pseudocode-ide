/**
 * Opening a practice question as a new program, and marking the answer. Phone version of js/app.js
 * `openPractice`, `gradeAnswer` and `markPractice`: the model answer is run on each test to get the exact
 * expected output; marking runs the student's answer on the tests, then asks the AI to mark it point by point.
 */
import { useCallback } from 'react';

import { useEngine } from '@/engine/EngineProvider';
import { runCase, splitInput } from '@/engine/runCase';
import { usePrograms, type Program } from '@/state/ProgramsProvider';
import { useProgress } from '@/state/ProgressProvider';
import { useSettings } from '@/state/SettingsProvider';
import { normOut, tid, type TestCase } from '@/tests/types';

import { requestMark } from './api';
import { slugName, type Task } from './types';
import { tr } from '@/i18n';

const cell = (x: unknown) => String(x).trim().replace(/\n/g, ' / ').replace(/\|/g, '/');

export function usePractice() {
  const engine = useEngine();
  const { create, update, files } = usePrograms();
  const { settings } = useSettings();
  const { bump } = useProgress();

  /** Makes a new program for the question: starter code, tests with checked expected outputs, and the task. */
  const openPractice = useCallback(async (task: Task) => {
    const made: TestCase[] = [];
    let checked = !!task.solution;
    for (const t of task.tests ?? []) {
      let expected = t.expected || '';
      let review = true;
      if (task.solution) {
        const m = await runCase(engine, { code: task.solution, stdin: splitInput(t.input), files, strict: settings.strict, ms: 5000 });
        if (m.ok && !m.tle) { expected = m.out; review = false; } else checked = false;
      }
      made.push({ id: tid(), name: t.name, input: t.input, expected, auto: true, review });
    }
    const saved: Task = { ...task, tests: made.map((t) => ({ name: t.name, input: t.input, expected: t.expected })) };
    const p = create({ name: `${slugName(task.title)}.pseudo`, code: task.starter || '// Write your answer here\n', input: '', tests: made, task: saved });
    bump('practice');
    return { program: p, tests: made.length, checked };
  }, [engine, files, settings.strict, create, bump]);

  /** Marks the program's answer. Returns the score, or throws with a message for the student. */
  const markPractice = useCallback(async (p: Program, o: { heading?: string; meta?: string; withSolution?: boolean; footer?: string } = {}) => {
    const task = p.task;
    if (!task) throw new Error(tr('This program has no practice question. Make one in the Buddy tab first.'));
    if (!task.markScheme?.length) throw new Error(tr('This question has no mark scheme, so I can\'t mark it.'));
    if (task.exam && !o.heading) throw new Error(tr('This is an exam: submit it with the Submit button.'));
    if (!o.heading && (!p.code.trim() || /^\s*(\/\/[^\n]*\s*|DECLARE[^\n]*\s*)*$/i.test(p.code))) throw new Error(tr('Write your answer in {name} first.', { name: p.name }));
    const results: { name: string; input: string; expected: string; got: string; pass: boolean }[] = [];
    for (const t of task.tests ?? []) {
      const m = await runCase(engine, { code: p.code, stdin: splitInput(t.input), files, strict: settings.strict, ms: 5000 });
      const got = m.tle ? '(took too long)' : !m.ok ? `(error: ${m.error?.message ?? 'error'})` : m.out;
      results.push({ name: t.name, input: t.input, expected: t.expected, got, pass: m.ok && !m.tle && normOut(m.out) === normOut(t.expected) });
    }
    const passed = results.filter((r) => r.pass).length;
    const testText = results.map((r) => `${r.pass ? 'PASS' : 'FAIL'} ${r.name} | input: ${r.input.replace(/\n/g, ', ')} | expected: ${r.expected.trim().replace(/\n/g, ' / ')} | got: ${String(r.got).trim().replace(/\n/g, ' / ')}`).join('\n');
    const res = await requestMark({ question: task.question, markScheme: task.markScheme, code: p.code, tests: testText });
    const rows = res.points.map((x) => `| ${x.awarded >= x.marks ? '✅' : x.awarded > 0 ? '🟡' : '❌'} ${cell(x.point)} | ${x.awarded}/${x.marks} | ${cell(x.comment || '')} |`).join('\n');
    const testRows = results.map((r) => `| ${r.pass ? '✅' : '❌'} ${cell(r.name)} | ${r.input.replace(/\n/g, ', ').replace(/\|/g, '/') || '(none)'} | ${cell(r.expected)} | ${cell(r.got)} |`).join('\n');
    const pct = res.outOf ? Math.round((res.score / res.outOf) * 100) : 0;
    const md = `# ${o.heading ?? 'Marked answer'}\n\n**Score: ${res.score} / ${res.outOf}** (${pct}%)${o.meta ? ` · ${o.meta}` : ''}${results.length ? ` · tests passed ${passed} / ${results.length}` : ''}\n\n${res.summary || ''}\n\n` +
      `## ${task.msOfficial ? 'Official mark scheme' : 'Mark scheme'}\n\n| Marking point | Marks | Examiner's comment |\n|---|---|---|\n${rows}\n` +
      (res.improve?.length ? `\n## To improve\n\n${res.improve.map((x) => '- ' + x).join('\n')}\n` : '') +
      (results.length ? `\n## Tests\n\n| Test | Input | Expected | Your output |\n|---|---|---|---|\n${testRows}\n` : '') +
      (o.withSolution && task.solution ? `\n## Model answer\n\nOne possible answer. Yours can be different and still get full marks.\n\n\`\`\`pseudo\n${task.solution.trim()}\n\`\`\`\n` : '') +
      `\n---\n*${o.footer ? o.footer : task.msOfficial ? "Marked by AI, point by point, against the official mark scheme you gave. A teacher's marking may differ slightly." : 'Marked by AI against an AI-written mark scheme, so treat the score as a guide, not an official grade.'}*\n`;
    update(p.id, { task: { ...task, exam: false, lastMark: md } });
    if (!task.exam && !task.assignmentId) bump('marked');
    return { score: res.score, outOf: res.outOf, passed, total: results.length };
  }, [engine, files, settings.strict, update, bump]);

  return { openPractice, markPractice };
}
