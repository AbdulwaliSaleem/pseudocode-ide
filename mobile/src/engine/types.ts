/** Shapes shared between the app and the engine bridge. Keep in sync with js/engine.js `describe()`. */

export type Example = {
  id: string;
  title: string;
  group: string;
  desc?: string;
  input?: string;
  code: string;
  tests?: { name?: string; input: string; expected: string }[];
};

export type ReferenceItem = { label: string; code: string; note?: string };
export type ReferenceSection = { title: string; items: ReferenceItem[] };

/** An error as returned by the engine's `describe(err)`. Line 0 means "no line". */
export type EngineError = {
  message: string;
  line: number;
  col?: number;
  len?: number;
  kind?: 'syntax' | 'type' | 'runtime' | 'internal' | string;
  trace?: { name: string; line: number }[] | null;
};

/** A compile warning from the engine (note: `msg`, not `message`). `info` = gentle style tip, not a problem. */
export type EngineWarning = { line: number; col?: number; len?: number; msg: string; info?: boolean };

export type CheckResult = { errors: EngineError[]; warnings: EngineWarning[] };

export type RunOptions = {
  code: string;
  /** Lines given to INPUT before the program asks interactively. */
  stdin: string[];
  /** Virtual text files the program can read/write (name → contents). */
  files?: Record<string, string>;
  strict?: boolean;
  /** When stdin runs out, ask the user instead of failing. */
  interactive?: boolean;
  /** Step-through debugging: 'step' pauses on the first line, 'run' runs to the first breakpoint. */
  debug?: { mode: 'step' | 'run'; bps: number[] } | null;
  /** Generated test: the engine invents INPUT values from this spec (see engine.js makeProvider). */
  spec?: unknown;
};

/** A debugger snapshot of one array (values already formatted as text). */
export type DbgArray = { lo: number[]; hi: number[]; type: string; size: number; data: string[] };
/** One trace table row: the line, the variables that changed, and anything output. */
export type TraceRow = { line: number; ch: Record<string, string>; out?: string; err?: boolean };
/** Sent when the debugger pauses on a line. */
export type DbgPause = { line: number; stack: string[]; scal: Record<string, string>; arrs: Record<string, DbgArray>; rows: TraceRow[]; files: Record<string, string> };
export type DbgDone = { rows: TraceRow[]; last: { scal: Record<string, string>; arrs: Record<string, DbgArray> } | null } | null;

type RunExtras = { dbg?: DbgDone; counts?: Record<string, number> | null; tooMuch?: boolean; inputs?: string[] };
export type RunResult =
  | ({ ok: true; ms: number; files: Record<string, string> } & RunExtras)
  | ({ ok: false; phase: 'compile' | 'runtime' | 'stopped'; error?: EngineError; ms?: number; files?: Record<string, string> } & RunExtras);

/** Messages the WebView sends to React Native. */
export type FromWebView =
  | { type: 'ready' }
  | { type: 'out'; runId: number; text: string }
  | { type: 'input-request'; runId: number }
  | ({ type: 'done'; runId: number; ok: boolean; phase?: 'compile' | 'runtime'; error?: EngineError; ms?: number; files?: Record<string, string> } & RunExtras)
  | ({ type: 'dbg'; runId: number } & DbgPause)
  | { type: 'gin'; runId: number; v: string }
  | { type: 'compile-result'; id: number; result: { js?: string; error?: EngineError } | null }
  | { type: 'analyze-result'; id: number; result: unknown }
  | { type: 'check-result'; id: number; result: CheckResult }
  | { type: 'format-result'; id: number; code: string | null };
