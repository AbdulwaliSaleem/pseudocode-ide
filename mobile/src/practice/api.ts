/**
 * Practice questions and marking through the website's /api/buddy (Gemini on the server). Same requests as
 * js/buddy.js `runTask` (modes "practice" and "convert") and js/app.js `gradeAnswer` (mode "mark").
 */
import { SITE_URL } from '@/lib/config';

import type { MarkPoint, Task } from './types';
import { tr } from '@/i18n';

async function post<T>(body: object, timeoutMs: number): Promise<{ status: number; j: T | null }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(`${SITE_URL}/api/buddy`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal });
    return { status: r.status, j: (await r.json().catch(() => null)) as T | null };
  } catch {
    return { status: 0, j: null };
  } finally {
    clearTimeout(timer);
  }
}

const why = (status: number, error: string | undefined, fallback: string) =>
  status === 0 ? "I can't reach the internet right now. Check your connection and try again."
    : status === 429 ? "I've made a lot of questions just now. Wait a few minutes and try again."
      : status === 503 ? 'Practice questions need the AI, which is switched off at the moment.'
        : error || fallback;

/** A new practice question on a topic, or the student's own question (pasted text, optional mark scheme). */
export async function requestTask(payload: { mode: 'practice'; topic: string; size: 'short' | 'long'; exam?: boolean; brief?: string } | { mode: 'convert'; text: string; msText?: string; file?: { mime: string; data: string } | null; msFile?: { mime: string; data: string } | null }): Promise<Task> {
  const { status, j } = await post<{ task?: Task; error?: string }>(payload, 65000);
  if (status === 200 && j?.task) return j.task;
  throw new Error(why(status, j?.error, tr("I couldn't do that this time. Please try again.")));
}

export type MarkResult = { score: number; outOf: number; points: (MarkPoint & { awarded: number; comment?: string })[]; summary?: string; improve?: string[] };

export async function requestMark(o: { question: string; markScheme: MarkPoint[]; code: string; tests: string }): Promise<MarkResult> {
  const { status, j } = await post<{ result?: MarkResult; error?: string }>({ mode: 'mark', ...o }, 65000);
  if (status === 200 && j?.result) return j.result;
  throw new Error(status === 429 ? tr('Too many requests just now. Wait a few minutes and try again.') : why(status, j?.error, tr('Marking failed. Please try again.')));
}

/** One marked question part from mode "exam" (a teacher marking a whole school exam). */
export type ExamQuestion = { number: string; marks: number; awarded: number; answer: string; points: { point: string; marks: number; awarded: number }[]; comment: string };
export type ExamResult = { title: string; score: number; outOf: number; questions: ExamQuestion[]; summary: string; improve: string[]; unclear: string[]; scheme: 'given' | 'written' };
export type ExamSection = { text: string; files: { mime: string; data: string }[] };

/** Marks one student's exam: the questions, their answers and an optional mark scheme (api/buddy.js mode "exam"). */
export async function requestExamMark(o: { questions: ExamSection; answers: ExamSection; scheme: ExamSection }): Promise<ExamResult> {
  // The server may take up to 300 s on a long exam (vercel.json maxDuration).
  const { status, j } = await post<{ result?: ExamResult; error?: string }>({ mode: 'exam', ...o }, 300000);
  if (status === 200 && j?.result) return j.result;
  throw new Error(status === 429 ? tr('Too many requests just now. Wait a few minutes and try again.')
    : status === 503 ? tr('AI marking is switched off at the moment.') : why(status, j?.error, tr('Marking failed. Please try again.')));
}

/** Plain-text report to share or copy (same wording as the website's "Copy report"). */
export function examReport(x: ExamResult): string {
  const pct = x.outOf ? Math.round((x.score / x.outOf) * 100) : 0;
  return [
    `${x.title}: ${x.score}/${x.outOf} (${pct}%)`,
    x.scheme === 'given' ? tr('Marked with your mark scheme.') : tr('No mark scheme was given, so the buddy wrote one.'),
    '',
    ...x.questions.map((q) => `${q.number}: ${q.awarded}/${q.marks}${q.comment ? ` - ${q.comment}` : ''}`),
    '',
    x.summary,
    ...(x.improve.length ? ['', tr('To work on:'), ...x.improve.map((i) => `- ${i}`)] : []),
  ].join('\n');
}
