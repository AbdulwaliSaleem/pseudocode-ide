/**
 * Talks to the website's /api/buddy (Google Gemini on the server; the key never reaches the app).
 * Same request shape as js/buddy.js on the website. The server limits each visitor to 20 questions per 10 minutes.
 */
import { postBuddy } from '@/plan/plan';
import type { Persona } from '@/engine/generated/personas';
import { tr } from '@/i18n';

export type ChatMsg = { who: 'user' | 'buddy'; text: string };

export async function askBuddy(opts: {
  question: string; code: string; error?: { message: string; line?: number } | null; history: ChatMsg[]; persona: Persona;
}): Promise<string> {
  const { status, j } = await postBuddy<{ answer?: string }>({
    question: opts.question,
    code: opts.code,
    error: opts.error ?? undefined,
    history: opts.history.slice(-6),
    persona: { name: opts.persona.name, role: opts.persona.role, style: opts.persona.style },
  }, 65000);
  if (status === 200 && j?.answer) return j.answer;
  if (status === 0) throw new Error(tr("I can't reach the internet right now. Check your connection and try again."));
  if (status === 429) throw new Error(tr('You asked a lot of questions quickly. Wait a few minutes, then ask again.'));
  if (status === 503) throw new Error(tr('AI answers are switched off at the moment.'));
  throw new Error(j?.error || tr('Something went wrong. Please try again.'));
}
