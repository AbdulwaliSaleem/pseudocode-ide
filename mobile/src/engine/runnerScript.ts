/**
 * The JavaScript that runs INSIDE the hidden WebView, next to the engine source.
 *
 * Why a WebView? The engine compiles pseudocode to JavaScript and runs it with `new AsyncFunction(...)`.
 * React Native's Hermes engine cannot reliably compile new code at runtime, and a stuck loop would freeze the
 * app. A WebView is a full browser engine in its own process: compiled programs run there, and Stop simply
 * reloads the WebView (see EngineProvider.tsx), which kills any endless loop instantly.
 *
 * Protocol (all messages are JSON):
 *   RN → WebView: window.__pseudo.receive({ type: 'run' | 'input' | 'check' | 'format', ... })
 *                 (sent with webView.injectJavaScript)
 *   WebView → RN: window.ReactNativeWebView.postMessage(JSON.stringify(msg)), msg is a `FromWebView`
 *                 (see types.ts)
 *
 * This file is plain ES2019 in a string, so it is NOT type-checked or transpiled: keep it simple.
 * It is tested in a real browser by `npm run test:bridge` (scripts/test-bridge.js).
 */
export const RUNNER_SCRIPT = String.raw`
(function () {
  "use strict";
  var E = PseudoEngine();
  var AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
  function send(m) {
    var s = JSON.stringify(m);
    if (window.ReactNativeWebView) window.ReactNativeWebView.postMessage(s);
    else if (window.__pseudoTestSink) window.__pseudoTestSink(m);
  }

  var pending = null, buf = "", last = 0, runId = 0, dbg = null;

  // Debugger (same as the website's worker in js/app.js "runner"): turns the variables in scope into display text,
  // one flat entry per scalar and per array element, so changes can be listed like a trace table.
  function snapVars(obj) {
    var scal = {}, arrs = {}, flat = {};
    Object.keys(obj).forEach(function (k) {
      var v = obj[k];
      if (v && v.__arr) {
        var n = Math.min(v.data.length, 400), data = [];
        var cols = v.lo.length > 1 ? v.hi[1] - v.lo[1] + 1 : 1;
        for (var i = 0; i < n; i++) {
          var d = v.data[i] === undefined ? "" : E.fmt(v.data[i]);
          data.push(d);
          var label = v.lo.length > 1 ? (v.lo[0] + Math.floor(i / cols)) + ", " + (v.lo[1] + (i % cols)) : String(v.lo[0] + i);
          flat[k + "[" + label + "]"] = d;
        }
        arrs[k] = { lo: v.lo, hi: v.hi, type: v.type, size: v.data.length, data: data };
      } else {
        var d2 = v === undefined ? "" : E.fmt(v);
        scal[k] = d2;
        flat[k] = d2;
      }
    });
    return { scal: scal, arrs: arrs, flat: flat };
  }
  function flush() {
    if (buf) { send({ type: "out", runId: runId, text: buf }); buf = ""; }
    last = Date.now();
  }

  function dbgDone() { return dbg ? { rows: dbg.rows, last: dbg.last && { scal: dbg.last.scal, arrs: dbg.last.arrs } } : null; }

  async function run(m) {
    runId = m.runId;
    pending = null; buf = ""; last = Date.now();
    var compiled;
    try { compiled = E.compile(m.code, { strict: !!m.strict, debug: !!m.debug }); }
    catch (err) { send({ type: "done", runId: runId, ok: false, phase: "compile", error: E.describe(err) }); return; }
    var waited = 0, prov = null, tooMuch = false;
    // Generated tests: the engine makes up INPUT values (same as the website's Tests tab).
    if (m.spec) { try { prov = E.makeProvider(E.analyzeInputs(m.code), m.spec); } catch (err) { prov = null; } }
    dbg = m.debug ? { mode: m.debug.mode, bps: m.debug.bps || [], depth: 0, curDepth: 0, prev: null, prevLine: 0, rows: [], outSince: "", resume: null, steps: 0, target: null, last: null } : null;
    var R = E.createRuntime({
      debug: dbg ? async function (line, snap, recordOnly) {
        var st = snapVars(snap());
        if (dbg.prev) {
          var ch = {}, any = false;
          for (var k in st.flat) {
            if (dbg.prev[k] !== st.flat[k] && !(dbg.prev[k] === undefined && st.flat[k] === "")) { ch[k] = st.flat[k]; any = true; }
          }
          if (any || dbg.outSince) {
            if (dbg.rows.length < 5000) dbg.rows.push({ line: dbg.prevLine, ch: ch, out: dbg.outSince.replace(/\n$/, "") });
            dbg.outSince = "";
          }
        }
        dbg.prev = st.flat;
        dbg.prevLine = line;
        dbg.last = st;
        if (line < 0 || recordOnly) return;
        dbg.steps++;
        var depth = R.stack.length;
        var pause = dbg.mode === "step" || (dbg.mode === "over" && depth <= dbg.depth) || (dbg.mode === "out" && depth < dbg.depth) || dbg.bps.indexOf(line) >= 0 || dbg.target === line;
        if (!pause) {
          if (dbg.steps % 4000 === 0) { flush(); await new Promise(function (r) { setTimeout(r, 0); }); }
          return;
        }
        dbg.target = null;
        dbg.curDepth = depth;
        flush();
        send({ type: "dbg", runId: runId, line: line, stack: R.stack.map(function (f) { return f.name; }), scal: st.scal, arrs: st.arrs, rows: dbg.rows.splice(0), files: R.fileSnapshot() });
        await new Promise(function (res) { dbg.resume = res; });
      } : null,
      nextInput: prov ? function (name, type, line) {
        var v = prov.next(name, type, line);
        if (v === null) { tooMuch = true; return null; }
        send({ type: "gin", runId: runId, v: v });
        return v;
      } : null,
      stdin: m.stdin || [],
      files: m.files || {},
      write: function (s) { buf += s; if (dbg) dbg.outSince += s; if (buf.length > 16384 || Date.now() - last > 40) flush(); },
      requestInput: m.interactive ? function () {
        flush();
        send({ type: "input-request", runId: runId });
        var t = performance.now();
        return new Promise(function (res) { pending = function (v) { waited += performance.now() - t; res(v); }; });
      } : null,
    });
    var t0 = performance.now();
    try {
      await new AsyncFunction("R", compiled.js)(R);
      flush();
      send({ type: "done", runId: runId, ok: true, ms: performance.now() - t0 - waited, files: R.fileSnapshot(), counts: prov && prov.counts, dbg: dbgDone() });
    } catch (err) {
      flush();
      if (dbg && (dbg.outSince || dbg.prev)) dbg.rows.push({ line: dbg.prevLine, ch: {}, out: dbg.outSince.replace(/\n$/, ""), err: true });
      send({ type: "done", runId: runId, ok: false, phase: "runtime", error: E.describe(err, R), ms: performance.now() - t0 - waited, files: R.fileSnapshot(), counts: prov && prov.counts, tooMuch: tooMuch, dbg: dbgDone() });
    }
  }

  window.__pseudo = {
    receive: function (m) {
      if (m.type === "run") { run(m); return; }
      if (m.type === "input") { if (pending) { var r = pending; pending = null; r(String(m.value)); } return; }
      if (m.type === "dbg-cmd") {
        if (!dbg) return;
        dbg.mode = m.cmd;
        dbg.depth = dbg.curDepth;
        dbg.target = m.target || null;
        if (m.bps) dbg.bps = m.bps;
        var res = dbg.resume;
        dbg.resume = null;
        if (res) res();
        return;
      }
      if (m.type === "compile") {
        var out = null;
        try { out = { js: E.compile(m.code, { strict: !!m.strict }).js }; } catch (err) { out = { error: E.describe(err) }; }
        send({ type: "compile-result", id: m.id, result: out });
        return;
      }
      if (m.type === "analyze") {
        var plan = null;
        try { var a = E.analyzeInputs(m.code); plan = { analysis: a, plan: a.vars.length ? E.planTests(a, m.counts || {}) : null }; } catch (err) { plan = null; }
        send({ type: "analyze-result", id: m.id, result: plan });
        return;
      }
      if (m.type === "check") {
        var result;
        try { result = E.check(m.code, { strict: !!m.strict }); }
        catch (err) { result = { errors: [E.describe(err)], warnings: [] }; }
        send({ type: "check-result", id: m.id, result: result });
        return;
      }
      if (m.type === "format") {
        var code = null;
        try { code = E.format(m.code); } catch (err) { code = null; }
        send({ type: "format-result", id: m.id, code: code });
      }
    },
  };
  send({ type: "ready" });
})();
`;
