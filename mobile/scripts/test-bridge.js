#!/usr/bin/env node
/*
 * Tests the WebView bridge (src/engine/runnerScript.ts) without a phone: it runs the exact script that the
 * WebView runs, inside Node's vm with a fake `window`, and checks run / interactive input / errors / check / format.
 *
 *   npm run test:bridge
 */
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const ts = fs.readFileSync(path.join(__dirname, "..", "src", "engine", "runnerScript.ts"), "utf8");
const m = ts.match(/String\.raw`([\s\S]*?)`;/);
if (!m) throw new Error("Could not find RUNNER_SCRIPT in runnerScript.ts");
const runner = m[1];
const engine = fs.readFileSync(path.join(__dirname, "..", "..", "js", "engine.js"), "utf8");

function boot() {
  const msgs = [];
  const window = { __pseudoTestSink: (msg) => msgs.push(JSON.parse(JSON.stringify(msg))) };
  const ctx = vm.createContext({ window, performance, setTimeout, console, Promise });
  vm.runInContext(engine + "\n" + runner, ctx);
  return { msgs, send: (msg) => window.__pseudo.receive(msg) };
}
const until = async (msgs, pred, ms = 3000) => {
  const t = Date.now();
  while (Date.now() - t < ms) { const f = msgs.find(pred); if (f) return f; await new Promise((r) => setTimeout(r, 5)); }
  throw new Error("timed out waiting for message; got " + JSON.stringify(msgs).slice(0, 500));
};
const output = (msgs, runId) => msgs.filter((x) => x.type === "out" && x.runId === runId).map((x) => x.text).join("");

(async () => {
  let pass = 0;
  const ok = (name) => { pass++; console.log("  ✓ " + name); };

  { const b = boot(); assert.ok(b.msgs.some((x) => x.type === "ready")); ok("sends ready"); }

  { // plain run with stdin
    const b = boot();
    b.send({ type: "run", runId: 1, code: 'DECLARE N : INTEGER\nINPUT N\nOUTPUT "Double: ", N * 2', stdin: ["21"] });
    const d = await until(b.msgs, (x) => x.type === "done");
    assert.strictEqual(d.ok, true);
    assert.strictEqual(output(b.msgs, 1), "Double: 42\n");
    ok("runs a program with stdin");
  }

  { // interactive input
    const b = boot();
    b.send({ type: "run", runId: 2, code: 'DECLARE S : STRING\nINPUT S\nOUTPUT "Hi ", S', stdin: [], interactive: true });
    await until(b.msgs, (x) => x.type === "input-request" && x.runId === 2);
    b.send({ type: "input", value: "Ada" });
    const d = await until(b.msgs, (x) => x.type === "done");
    assert.strictEqual(d.ok, true);
    assert.strictEqual(output(b.msgs, 2), "Hi Ada\n");
    ok("asks for input interactively");
  }

  { // compile error
    const b = boot();
    b.send({ type: "run", runId: 3, code: "IF X > 1 THEN\nOUTPUT X", stdin: [] });
    const d = await until(b.msgs, (x) => x.type === "done");
    assert.strictEqual(d.ok, false); assert.strictEqual(d.phase, "compile"); assert.ok(d.error.line >= 1);
    ok("reports compile errors with a line");
  }

  { // runtime error
    const b = boot();
    b.send({ type: "run", runId: 4, code: "DECLARE A : ARRAY[1:3] OF INTEGER\nA[5] ← 1", stdin: [] });
    const d = await until(b.msgs, (x) => x.type === "done");
    assert.strictEqual(d.ok, false); assert.strictEqual(d.phase, "runtime"); assert.strictEqual(d.error.line, 2);
    ok("reports runtime errors with a line");
  }

  { // check + format
    const b = boot();
    b.send({ type: "check", id: 7, code: "OUTPUT 1" });
    const c = await until(b.msgs, (x) => x.type === "check-result" && x.id === 7);
    assert.deepStrictEqual(c.result.errors, []);
    b.send({ type: "check", id: 8, code: "OUTPUT (1" });
    const c2 = await until(b.msgs, (x) => x.type === "check-result" && x.id === 8);
    assert.strictEqual(c2.result.errors.length, 1);
    b.send({ type: "format", id: 9, code: "IF 1 > 0 THEN\nOUTPUT 1\nENDIF" });
    const f = await until(b.msgs, (x) => x.type === "format-result" && x.id === 9);
    assert.ok(/\n\s+OUTPUT 1/.test(f.code), "format indents: " + f.code);
    ok("checks and formats code");
  }

  { // files
    const b = boot();
    b.send({ type: "run", runId: 5, code: 'OPENFILE "a.txt" FOR WRITE\nWRITEFILE "a.txt", "hello"\nCLOSEFILE "a.txt"', stdin: [], files: {} });
    const d = await until(b.msgs, (x) => x.type === "done");
    assert.strictEqual(d.ok, true); assert.ok(/hello/.test(d.files["a.txt"]));
    ok("returns written files");
  }

  { // debugger: pause, step, trace table rows
    const b = boot();
    b.send({ type: "run", runId: 6, code: "DECLARE T : INTEGER\nT ← 0\nFOR I ← 1 TO 3\n    T ← T + I\nNEXT I\nOUTPUT T", stdin: [], debug: { mode: "step", bps: [] } });
    const p1 = await until(b.msgs, (x) => x.type === "dbg");
    assert.ok(p1.line >= 1, "pauses on a line");
    b.send({ type: "dbg-cmd", cmd: "step", bps: [] });
    await until(b.msgs, (x) => x.type === "dbg" && x !== p1);
    b.send({ type: "dbg-cmd", cmd: "run", bps: [] });
    const d = await until(b.msgs, (x) => x.type === "done");
    assert.strictEqual(d.ok, true);
    assert.ok(d.dbg && d.dbg.rows.some((r) => r.ch.T === "6"), "trace table has T = 6");
    assert.ok(d.dbg.rows.some((r) => r.out === "6"), "trace table has the OUTPUT");
    ok("debugger pauses, steps and fills the trace table");
  }

  { // breakpoints + compile
    const b = boot();
    b.send({ type: "run", runId: 7, code: "X ← 1\nX ← 2\nX ← 3\nOUTPUT X", stdin: [], debug: { mode: "run", bps: [3] } });
    const p = await until(b.msgs, (x) => x.type === "dbg");
    assert.strictEqual(p.line, 3); assert.strictEqual(p.scal.X, "2");
    b.send({ type: "dbg-cmd", cmd: "run", bps: [3] });
    await until(b.msgs, (x) => x.type === "done");
    b.send({ type: "compile", id: 10, code: "OUTPUT 1" });
    const c = await until(b.msgs, (x) => x.type === "compile-result");
    assert.ok(c.result && typeof c.result.js === "string" && c.result.js.length > 0);
    ok("runs to a breakpoint and compiles to JavaScript");
  }

  { // generated tests: analyze, then run with a spec (the engine picks the INPUT values)
    const b = boot();
    const code = "DECLARE N : INTEGER\nINPUT N\nIF N > 10 THEN\n    OUTPUT \"big\"\nELSE\n    OUTPUT \"small\"\nENDIF";
    b.send({ type: "run", runId: 8, code, stdin: [], spec: { kind: "typical", seed: 1, name: "Typical values" } });
    const gin = await until(b.msgs, (x) => x.type === "gin");
    const d = await until(b.msgs, (x) => x.type === "done" && x.runId === 8);
    assert.strictEqual(d.ok, true); assert.ok(gin.v !== undefined && d.counts, "records inputs and counts");
    b.send({ type: "analyze", id: 11, code, counts: d.counts });
    const a = await until(b.msgs, (x) => x.type === "analyze-result");
    assert.ok(a.result && a.result.analysis.vars.length === 1 && a.result.plan.length >= 3, "plans several tests");
    ok("generates test inputs and a test plan");
  }

  console.log(`Bridge tests: ${pass} passed`);
})().catch((e) => { console.error("✗", e.message); process.exit(1); });
