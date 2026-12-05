/** Debugger state kept by the Code tab (src/app/(tabs)/index.tsx). Mirrors the website's Dbg in js/app.js. */
import type { DbgArray, TraceRow } from '@/engine/types';

export type DebugView = { scal: Record<string, string>; arrs: Record<string, DbgArray>; stack: string[] };
export type DebugState = {
  active: boolean;
  /** Line it is paused on; 0 while running. */
  line: number;
  finished: boolean;
  view: DebugView;
  prev: DebugView | null;
  rows: TraceRow[];
  /** Trace table columns, in the order variables first changed. */
  cols: string[];
  startFiles: Record<string, string>;
  files: Record<string, string>;
};

export const emptyDebug = (): DebugState => ({
  active: false, line: 0, finished: false, view: { scal: {}, arrs: {}, stack: [] }, prev: null, rows: [], cols: [], startFiles: {}, files: {},
});

/** Adds trace rows and any new columns (immutably). */
export function addRows(s: DebugState, rows: TraceRow[] | undefined): Pick<DebugState, 'rows' | 'cols'> {
  if (!rows?.length) return { rows: s.rows, cols: s.cols };
  const cols = [...s.cols];
  for (const r of rows) for (const k of Object.keys(r.ch)) if (!cols.includes(k)) cols.push(k);
  return { rows: [...s.rows, ...rows], cols };
}
