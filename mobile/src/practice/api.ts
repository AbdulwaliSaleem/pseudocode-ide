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
export async function requestTask(payload: { mode: 'practice'; topic: string; size: 'short' | 'long'; exam?: boolean } | { mode: 'convert'; text: string; msText?: string; file?: { mime: string; data: string } | null; msFile?: { mime: string; data: string } | null }): Promise<Task> {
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
