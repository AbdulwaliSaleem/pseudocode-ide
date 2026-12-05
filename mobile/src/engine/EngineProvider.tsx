/**
 * EngineProvider: owns ONE hidden WebView that hosts the website's pseudocode engine, and gives screens
 * `useEngine()` to run, check and format code. Read mobile/docs/ENGINE-BRIDGE.md before changing this.
 *
 * Stop = remount the WebView (new `key`). That kills a stuck program instantly and costs ~0.2 s.
 */
import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { HiddenWebView, type HiddenWebViewHandle } from './HiddenWebView';
import { buildRunnerHtml } from './runnerHtml';
import type { CheckResult, DbgPause, EngineError, FromWebView, RunOptions, RunResult } from './types';

type RunHandlers = {
  onOutput: (text: string) => void;
  onInputRequest: () => void;
  /** Debugger paused on a line (only when RunOptions.debug is set). */
  onPause?: (p: DbgPause) => void;
};

type EngineApi = {
  ready: boolean;
  running: boolean;
  /** Runs a program. Resolves when it finishes, fails, or is stopped. */
  run: (opts: RunOptions, handlers: RunHandlers) => Promise<RunResult>;
  /** Answers the program's current INPUT. */
  sendInput: (value: string) => void;
  stop: () => void;
  check: (code: string, strict?: boolean) => Promise<CheckResult | null>;
  /** Debugger: carry on after a pause. step / over / out, or run (to a breakpoint, or to `target`). */
  debugCmd: (cmd: 'step' | 'over' | 'out' | 'run', bps: number[], target?: number) => void;
  /** The JavaScript the engine makes from the program (View JavaScript). */
  compile: (code: string, strict?: boolean) => Promise<{ js?: string; error?: EngineError } | null>;
  /** INPUT analysis + test plan for generated tests (engine.js analyzeInputs / planTests). */
  analyze: (code: string, counts?: Record<string, number> | null) => Promise<{ analysis: { vars: unknown[]; usesRandom: boolean }; plan: { name: string }[] | null } | null>;
  format: (code: string) => Promise<string | null>;
};

const EngineContext = createContext<EngineApi | null>(null);

export function useEngine(): EngineApi {
  const ctx = useContext(EngineContext);
  if (!ctx) throw new Error('useEngine must be used inside <EngineProvider>');
  return ctx;
}

const HTML = buildRunnerHtml();



export function EngineProvider({ children }: { children: React.ReactNode }) {
  const webRef = useRef<HiddenWebViewHandle>(null);
  const [ready, setReady] = useState(false);
  const [running, setRunning] = useState(false);
  const [webKey, setWebKey] = useState(0);

  const readyRef = useRef(false);
  const readyWaiters = useRef<(() => void)[]>([]);
  const runIdRef = useRef(0);
  const current = useRef<{ runId: number; handlers: RunHandlers; resolve: (r: RunResult) => void; inputs: string[] } | null>(null);
  const reqId = useRef(0);
  const pendingReq = useRef(new Map<number, (v: any) => void>());

  const post = useCallback((msg: object) => {
    // JSON is valid JS, so the message can be embedded directly. `true;` keeps iOS from warning.
    webRef.current?.injectJavaScript(`window.__pseudo && window.__pseudo.receive(${JSON.stringify(msg)});true;`);
  }, []);

  const whenReady = useCallback(
    () => (readyRef.current ? Promise.resolve() : new Promise<void>((res) => readyWaiters.current.push(res))),
    []
  );

  const onMessage = useCallback((data: string) => {
    let m: FromWebView;
    try { m = JSON.parse(data); } catch { return; }
    switch (m.type) {
      case 'ready':
        readyRef.current = true;
        setReady(true);
        readyWaiters.current.splice(0).forEach((f) => f());
        break;
      case 'out':
        if (current.current?.runId === m.runId) current.current.handlers.onOutput(m.text);
        break;
      case 'dbg':
        if (current.current?.runId === m.runId) current.current.handlers.onPause?.(m);
        break;
      case 'gin':
        if (current.current?.runId === m.runId) current.current.inputs.push(m.v);
        break;
      case 'input-request':
        if (current.current?.runId === m.runId) current.current.handlers.onInputRequest();
        break;
      case 'done': {
        const c = current.current;
        if (!c || c.runId !== m.runId) break;
        current.current = null;
        setRunning(false);
        const extras = { dbg: m.dbg, counts: m.counts, tooMuch: m.tooMuch, inputs: c.inputs };
        c.resolve(m.ok
          ? { ok: true, ms: m.ms ?? 0, files: m.files ?? {}, ...extras }
          : { ok: false, phase: m.phase ?? 'runtime', error: m.error, ms: m.ms, files: m.files, ...extras });
        break;
      }
      case 'check-result':
      case 'compile-result':
      case 'analyze-result':
      case 'format-result': {
        const f = pendingReq.current.get(m.id);
        if (f) { pendingReq.current.delete(m.id); f(m.type === 'format-result' ? m.code : m.result); }
        break;
      }
    }
  }, []);

  const resetWebView = useCallback(() => {
    readyRef.current = false;
    setReady(false);
    // Anything still waiting on the old WebView gets "no answer".
    pendingReq.current.forEach((f) => f(null));
    pendingReq.current.clear();
    setWebKey((k) => k + 1);
  }, []);

  const stop = useCallback(() => {
    const c = current.current;
    if (!c) return;
    current.current = null;
    setRunning(false);
    c.resolve({ ok: false, phase: 'stopped' });
    resetWebView();
  }, [resetWebView]);

  // The WebView's process died (usually low memory): fail the current run and start a fresh WebView.
  const onCrash = useCallback(() => {
    const c = current.current;
    current.current = null;
    setRunning(false);
    c?.resolve({ ok: false, phase: 'runtime', error: { message: 'The program runner stopped unexpectedly (the phone may be low on memory). Try again.', line: 0, kind: 'internal' } });
    resetWebView();
  }, [resetWebView]);

  const run = useCallback(async (opts: RunOptions, handlers: RunHandlers): Promise<RunResult> => {
    if (current.current) stop();
    await whenReady();
    const runId = ++runIdRef.current;
    setRunning(true);
    return new Promise<RunResult>((resolve) => {
      current.current = { runId, handlers, resolve, inputs: [] };
      post({ type: 'run', runId, code: opts.code, stdin: opts.stdin, files: opts.files ?? {}, strict: !!opts.strict, interactive: !!opts.interactive, debug: opts.debug ?? null, spec: opts.spec ?? null });
    });
  }, [post, stop, whenReady]);

  const sendInput = useCallback((value: string) => post({ type: 'input', value }), [post]);

  const request = useCallback(async <T,>(msg: object): Promise<T | null> => {
    if (current.current) return null; // the page is busy running a program
    await whenReady();
    const id = ++reqId.current;
    return new Promise<T | null>((resolve) => {
      pendingReq.current.set(id, resolve);
      post({ ...msg, id });
      setTimeout(() => { if (pendingReq.current.delete(id)) resolve(null); }, 4000);
    });
  }, [post, whenReady]);

  const check = useCallback((code: string, strict?: boolean) => request<CheckResult>({ type: 'check', code, strict }), [request]);
  const format = useCallback((code: string) => request<string>({ type: 'format', code }), [request]);
  const compile = useCallback((code: string, strict?: boolean) => request<{ js?: string; error?: EngineError }>({ type: 'compile', code, strict }), [request]);
  const analyze = useCallback((code: string, counts?: Record<string, number> | null) =>
    request<{ analysis: { vars: unknown[]; usesRandom: boolean }; plan: { name: string }[] | null }>({ type: 'analyze', code, counts: counts ?? {} }), [request]);
  const debugCmd = useCallback((cmd: 'step' | 'over' | 'out' | 'run', bps: number[], target?: number) => post({ type: 'dbg-cmd', cmd, bps, target: target ?? null }), [post]);

  const api = useMemo<EngineApi>(() => ({ ready, running, run, sendInput, stop, check, format, debugCmd, compile, analyze }),
    [ready, running, run, sendInput, stop, check, format, debugCmd, compile, analyze]);

  return (
    <EngineContext.Provider value={api}>
      {children}
      <View style={styles.hidden} pointerEvents="none">
        <HiddenWebView key={webKey} ref={webRef} html={HTML} onMessage={onMessage} onCrash={onCrash} />
      </View>
    </EngineContext.Provider>
  );
}

const styles = StyleSheet.create({
  // Must have a real size: some Android versions don't run JS in a 0×0 WebView.
  hidden: { position: 'absolute', width: 2, height: 2, opacity: 0, left: -10, top: -10 },
});
