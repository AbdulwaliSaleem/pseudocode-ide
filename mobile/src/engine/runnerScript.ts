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

  var pending = null, buf = "", last = 0, runId = 0;
  function flush() {
    if (buf) { send({ type: "out", runId: runId, text: buf }); buf = ""; }
    last = Date.now();
  }

  async function run(m) {
    runId = m.runId;
    pending = null; buf = ""; last = Date.now();
    var compiled;
    try { compiled = E.compile(m.code, { strict: !!m.strict }); }
    catch (err) { send({ type: "done", runId: runId, ok: false, phase: "compile", error: E.describe(err) }); return; }
    var waited = 0;
    var R = E.createRuntime({
      stdin: m.stdin || [],
      files: m.files || {},
      write: function (s) { buf += s; if (buf.length > 16384 || Date.now() - last > 40) flush(); },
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
      send({ type: "done", runId: runId, ok: true, ms: performance.now() - t0 - waited, files: R.fileSnapshot() });
    } catch (err) {
      flush();
      send({ type: "done", runId: runId, ok: false, phase: "runtime", error: E.describe(err, R), ms: performance.now() - t0 - waited, files: R.fileSnapshot() });
    }
  }

  window.__pseudo = {
    receive: function (m) {
      if (m.type === "run") { run(m); return; }
      if (m.type === "input") { if (pending) { var r = pending; pending = null; r(String(m.value)); } return; }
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
