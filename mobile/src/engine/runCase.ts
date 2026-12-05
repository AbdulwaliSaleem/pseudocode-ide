/**
 * Runs a program once, without asking for input, and stops it after `ms` (a time limit). Used by Tests,
 * generated tests, practice questions and marking. Same job as the website's runCase/genCase (js/app.js),
 * which use a fresh Web Worker; here the one engine WebView is reused and Stop restarts it.
 */
import type { RunOptions, RunResult } from './types';

type Engine = { run: (o: RunOptions, h: { onOutput: (t: string) => void; onInputRequest: () => void }) => Promise<RunResult>; stop: () => void };

export type CaseRun = {
  ok: boolean; phase?: string; error?: { message: string; line: number }; out: string; ms: number; tle: boolean;
  inputs: string[]; counts?: Record<string, number> | null; tooMuch?: boolean;
};

const now = () => Date.now();

export const splitInput = (input: string) => {
  const text = (input || '').replace(/\r\n/g, '\n');
  return text === '' ? [] : text.replace(/\n$/, '').split('\n');
};

export async function runCase(engine: Engine, o: { code: string; stdin: string[]; files?: Record<string, string>; strict?: boolean; ms: number; spec?: object }): Promise<CaseRun> {
  let out = '';
  let tle = false;
  const t0 = now();
  const timer = setTimeout(() => { tle = true; engine.stop(); }, o.ms);
  const r = await engine.run(
    { code: o.code, stdin: o.stdin, files: o.files ?? {}, strict: o.strict, interactive: false, spec: o.spec },
    { onOutput: (t) => { out += t; }, onInputRequest: () => {} },
  );
  clearTimeout(timer);
  return {
    ok: r.ok, phase: r.ok ? undefined : r.phase, error: r.ok ? undefined : r.error, out, ms: r.ms ?? now() - t0,
    tle, inputs: r.inputs ?? [], counts: r.counts, tooMuch: r.tooMuch,
  };
}
