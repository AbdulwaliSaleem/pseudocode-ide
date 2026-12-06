/**
 * Talks to the website's /api/buddy (Google Gemini on the server; the key never reaches the app).
 * Same request shape as js/buddy.js on the website. The server limits each visitor to 20 questions per 10 minutes.
 */
import { SITE_URL } from '@/lib/config';
import type { Persona } from '@/engine/generated/personas';
import { tr } from '@/i18n';

export type ChatMsg = { who: 'user' | 'buddy'; text: string };

export async function askBuddy(opts: {
  question: string; code: string; error?: { message: string; line?: number } | null; history: ChatMsg[]; persona: Persona;
}): Promise<string> {
  let r: Response;
  try {
    r = await fetch(`${SITE_URL}/api/buddy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: opts.question,
        code: opts.code,
        error: opts.error ?? undefined,
        history: opts.history.slice(-6),
        persona: { name: opts.persona.name, role: opts.persona.role, style: opts.persona.style },
      }),
    });
  } catch {
    throw new Error(tr("I can't reach the internet right now. Check your connection and try again."));
  }
  const j = (await r.json().catch(() => null)) as { answer?: string; error?: string } | null;
  if (r.ok && j?.answer) return j.answer;
  if (r.status === 429) throw new Error(tr('You asked a lot of questions quickly. Wait a few minutes, then ask again.'));
  if (r.status === 503) throw new Error(tr('AI answers are switched off at the moment.'));
  throw new Error(j?.error || tr('Something went wrong. Please try again.'));
}
