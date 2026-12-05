/** Test cases, stored on each program (Program.tests). Same shape as the website's `pide.tests` entries (js/app.js "tests"). */
export type TestCase = {
  id: string;
  name: string;
  input: string;
  expected: string;
  /** Generated from the code (engine.js analyzeInputs / planTests). */
  auto?: boolean;
  /** Generated and not yet checked by the student: the expected output is just what the program printed. */
  review?: boolean;
};

export type Verdict = 'ac' | 'wa' | 're' | 'ce' | 'tle' | 'running';
export type TestResult = {
  verdict: Verdict;
  ms?: number;
  out?: string;
  message?: string;
  line?: number;
  /** Wrong answer: first output line that differs (1-based) and the two lines. */
  diffLine?: number;
  expLine?: string | null;
  gotLine?: string | null;
  /** Generated test whose program printed nothing. */
  silent?: boolean;
};

export const VERDICT: Record<Verdict, string> = {
  ac: 'Accepted', wa: 'Wrong answer', re: 'Runtime error', ce: 'Compilation error', tle: 'Time limit exceeded', running: 'Running…',
};

export const tid = () => Math.random().toString(36).slice(2, 10);

/** Same as the website: ignore trailing spaces on each line and trailing blank lines. */
export const normOut = (t: string) => t.replace(/\r\n/g, '\n').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '');

/** Compares the output with the expected output and gives a verdict, like the website's runOneTest. */
export function judge(out: string, expected: string, ms: number): TestResult {
  const got = normOut(out), exp = normOut(expected);
  if (got === exp) return { verdict: 'ac', ms, out };
  const g = got.split('\n'), e = exp.split('\n');
  let k = 0;
  while (k < g.length && k < e.length && g[k] === e[k]) k++;
  return { verdict: 'wa', ms, out, diffLine: k + 1, expLine: k < e.length ? e[k] : null, gotLine: k < g.length ? g[k] : null };
}
