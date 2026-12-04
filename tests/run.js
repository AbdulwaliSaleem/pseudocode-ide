// Runs the example programs and a set of checks through the engine in Node.
// Usage: node tests/run.js [--show]
const PseudoEngine = require("../js/engine.js");
const { EXAMPLES } = require("../js/examples.js");
const E = PseudoEngine();
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const show = process.argv.includes("--show");

async function run(code, input = "", opts = {}) {
  let out = "";
  const c = E.compile(code, opts);
  const R = E.createRuntime({
    stdin: input ? input.split(/\r?\n/) : [],
    files: opts.files || {},
    write: (s) => (out += s),
    debug: opts.onDebug || null,
  });
  try {
    await new AsyncFunction("R", c.js)(R);
    return { out, files: R.fileSnapshot(), warnings: c.warnings };
  } catch (err) {
    return { out, error: E.describe(err, R) };
  }
}

async function runSafe(code, input, opts) {
  try { return await run(code, input, opts); }
  catch (err) { return { out: "", error: E.describe(err) }; }
}

let pass = 0, fail = 0;
function expect(name, cond, detail) {
  if (cond) { pass++; }
  else { fail++; console.log("FAIL:", name, detail !== undefined ? JSON.stringify(detail, null, 1) : ""); }
}

(async () => {
  // Debug mode must not change what any example outputs, and must see every variable.
  for (const ex of EXAMPLES) {
    if (ex.id === "guess") continue;
    const a = await runSafe(ex.code, ex.input);
    let calls = 0;
    const b = await runSafe(ex.code, ex.input, { debug: true, onDebug: async (line, snap) => { calls++; snap(); } });
    expect(`example ${ex.id} gives the same output in debug mode`, a.out === b.out && !b.error === !a.error, { a: a.out.slice(0, 80), b: b.out.slice(0, 80), e: b.error });
    expect(`example ${ex.id} calls the debugger`, calls > 0);
  }
  {
    const lines = [];
    await run("Total <- 0\nFOR I <- 1 TO 2\n  Total <- Total + I\nNEXT I", "", { debug: true, onDebug: async (line, snap, rec) => { if (!rec) lines.push(line); } });
    expect("debugger pauses on each line and each loop check", lines.join(",") === "1,2,3,2,3,2,-1", lines.join(","));
  }
  for (const ex of EXAMPLES) {
    if (ex.id === "guess") continue;
    const r = await runSafe(ex.code, ex.input);
    expect(`example ${ex.id} runs`, !r.error, r.error);
    if (show) console.log(`--- ${ex.title} ---\n${r.out}`);
  }

  const cases = [
    ["output concat", 'OUTPUT "a", 1, TRUE, 2.5', "", "a1TRUE2.5\n"],
    ["real division", "OUTPUT 7 / 2\nOUTPUT 0.1 + 0.2", "", "3.5\n0.3\n"],
    ["div mod", "OUTPUT 17 DIV 5, \" \", 17 MOD 5, \" \", DIV(9, 4), MOD(9,4)", "", "3 2 21\n"],
    ["precedence", "OUTPUT 2 + 3 * 4 ^ 2", "", "50\n"],
    ["for step", "FOR i ← 10 TO 1 STEP -3\nOUTPUT i\nNEXT i", "", "10\n7\n4\n1\n"],
    ["for zero iters", "FOR i <- 5 TO 1\nOUTPUT i\nNEXT i\nOUTPUT \"done\"", "", "done\n"],
    ["while", "x <- 1\nWHILE x < 20 DO\nx <- x * 2\nENDWHILE\nOUTPUT x", "", "32\n"],
    ["case chars", "DECLARE c : CHAR\nc <- 'b'\nCASE OF c\n'a' : OUTPUT 1\n'b' : OUTPUT 2\nOUTPUT 22\nOTHERWISE OUTPUT 3\nENDCASE", "", "2\n22\n"],
    ["elseif", "x <- 5\nIF x < 3 THEN\nOUTPUT \"a\"\nELSEIF x < 6 THEN\nOUTPUT \"b\"\nELSE\nOUTPUT \"c\"\nENDIF", "", "b\n"],
    ["end if spaced", "IF TRUE THEN\nOUTPUT 1\nEND IF", "", "1\n"],
    ["input typed", "DECLARE a : INTEGER\nDECLARE b : REAL\nINPUT a\nINPUT b\nOUTPUT a + b", "3\n1.5", "4.5\n"],
    ["string funcs", 'OUTPUT LENGTH("Happy Days"), SUBSTRING("Happy Days", 1, 5), UCASE("ab"), LEFT("ABCDEFGH",3), RIGHT("ABCDEFGH", 3), MID("ABCDEFGH", 2, 3)', "", "10HappyABABCFGHBCD\n"],
    ["round int", "OUTPUT ROUND(6.97354, 2), \" \", INT(27.54), \" \", ROUND(2.5, 0)", "", "6.97 27 3\n"],
    ["byref", "PROCEDURE Inc(BYREF n : INTEGER)\nn <- n + 1\nENDPROCEDURE\nDECLARE A : ARRAY[1:3] OF INTEGER\nA[2] <- 5\nx <- 1\nCALL Inc(x)\nCALL Inc(A[2])\nOUTPUT x, A[2]", "", "26\n"],
    ["recursion", "FUNCTION Fib(n : INTEGER) RETURNS INTEGER\nIF n < 2 THEN\nRETURN n\nENDIF\nRETURN Fib(n-1) + Fib(n-2)\nENDFUNCTION\nOUTPUT Fib(20)", "", "6765\n"],
    ["globals in proc", "DECLARE Total : INTEGER\nPROCEDURE Add(n : INTEGER)\nTotal <- Total + n\nENDPROCEDURE\nTotal <- 0\nCALL Add(4)\nCALL Add(5)\nOUTPUT Total", "", "9\n"],
    ["case-insensitive ids", "DECLARE Count : INTEGER\ncount <- 3\nOUTPUT COUNT", "", "3\n"],
    ["string compare", 'OUTPUT "apple" < "banana", " ", "a" = "a"', "", "TRUE TRUE\n"],
    ["input prompt", 'INPUT "Name? ", n\nOUTPUT "Hi ", n', "Bo", "Name? \nHi Bo\n"],
    ["2d", "DECLARE G : ARRAY[0:1, 0:2] OF INTEGER\nG[1,2] <- 7\nOUTPUT G[1][2]", "", "7\n"],
    ["constant", "CONSTANT Rate = 0.5\nOUTPUT 10 * Rate", "", "5\n"],
    ["unicode ops", "IF 3 ≤ 4 AND 5 ≠ 6 THEN\nOUTPUT \"ok\"\nENDIF", "", "ok\n"],
    ["chr asc", "OUTPUT ASC('A'), CHR(66)", "", "65B\n"],
  ];
  for (const [name, code, input, want] of cases) {
    const r = await runSafe(code, input);
    expect(name, !r.error && r.out === want, { got: r.out, error: r.error && r.error.message });
  }

  // Programs that must fail, with the line and a phrase from the message.
  const errors = [
    ["missing endif", "IF x > 1 THEN\nOUTPUT 1", 1, "never closed"],
    ["undeclared read", "OUTPUT Totl", 1, "has not been declared"],
    ["typo suggestion", "DECLARE Total : INTEGER\nTotal <- 1\nOUTPUT Totl", 3, "Did you mean 'Total'"],
    ["lowercase keyword", 'output "hi"', 1, "capitals"],
    ["type mismatch", 'DECLARE n : INTEGER\nn <- "hello"', 2, "Type mismatch"],
    ["real into int", "DECLARE n : INTEGER\nn <- 7 / 2", 2, "REAL value 3.5"],
    ["bounds", "DECLARE A : ARRAY[1:5] OF INTEGER\nA[6] <- 1", 2, "out of range"],
    ["uninit", "DECLARE n : INTEGER\nOUTPUT n + 1", 2, "before it has been given a value"],
    ["div zero", "x <- 0\nOUTPUT 5 / x", 2, "Division by zero"],
    ["non bool cond", "x <- 1\nIF x THEN\nOUTPUT 1\nENDIF", 2, "TRUE or FALSE"],
    ["no return", "FUNCTION F() RETURNS INTEGER\nOUTPUT 1\nENDFUNCTION\nOUTPUT F()", 3, "without a RETURN"],
    ["wrong arg count", "PROCEDURE P(a : INTEGER)\nENDPROCEDURE\nCALL P(1, 2)", 3, "expects 1 argument"],
    ["strict mode", "x <- 1", 1, "strict mode", { strict: true }],
    ["bad input", "DECLARE n : INTEGER\nINPUT n", 2, "whole number", {}, "abc"],
    ["const assign", "CONSTANT Max = 3\nMax <- 4", 2, "CONSTANT"],
    ["string plus num", 'OUTPUT "a" + 1', 1, "Use &"],
    ["next mismatch", "FOR i <- 1 TO 3\nNEXT j", 2, "does not match"],
    ["endwhile in if", "WHILE TRUE DO\nIF 1 = 1 THEN\nOUTPUT 1\nENDWHILE", 4, "to close the IF"],
    ["read missing file", 'OPENFILE "x.txt" FOR READ', 1, "does not exist"],
    ["infinite recursion", "PROCEDURE P()\nCALL P()\nENDPROCEDURE\nCALL P()", 2, "nested calls"],
  ];
  for (const [name, code, line, phrase, opts, input] of errors) {
    const r = await runSafe(code, input || "", opts || {});
    expect(name, r.error && r.error.line === line && r.error.message.includes(phrase), r.error || r.out);
  }


  // Rainfall tests: the clean example, and a copy pasted from a PDF with
  // Symbol-font arrows and strings wrapped over two lines.
  const rain = EXAMPLES.find((e) => e.id === "rainfall");
  const pasted = rain.code
    .replace(/←/g, "")
    .replace('" day(s)"\n\n// checking', '"\nday(s)"\n\n// checking')
    .replace("because the longest period with no rainfall was 15", "because the longest\nperiod with no rainfall was 15");
  const norm = (t) => t.replace(/\r\n/g, "\n").split("\n").map((l) => l.replace(/\s+$/, "")).join("\n").replace(/\n+$/, "");
  for (const [label, code] of [["clean", rain.code], ["pasted", pasted]]) {
    for (const t of rain.tests) {
      const r = await runSafe(code, t.input);
      expect(`rainfall ${label}: ${t.name}`, !r.error && norm(r.out) === norm(t.expected), r.error || norm(r.out).split("\n").slice(365));
    }
  }

  // File system round trip.
  const fr = await runSafe('OPENFILE "in.txt" FOR READ\nREADFILE "in.txt", a\nREADFILE "in.txt", b\nCLOSEFILE "in.txt"\nOUTPUT b, a', "", { files: { "in.txt": "x\ny\n" } });
  expect("read file", fr.out === "yx\n", fr);

  // Formatter.
  const f = E.format("IF x > 1\nTHEN\nOUTPUT 1\nELSE\nOUTPUT 2\nENDIF\nFOR i <- 1 TO 2\nCASE OF i\n1 : OUTPUT 1\nOTHERWISE\nOUTPUT 3\nENDCASE\nNEXT i");
  expect("format", f === "IF x > 1\n    THEN\n        OUTPUT 1\n    ELSE\n        OUTPUT 2\nENDIF\nFOR i <- 1 TO 2\n    CASE OF i\n        1 : OUTPUT 1\n        OTHERWISE\n            OUTPUT 3\n    ENDCASE\nNEXT i", f);

  // Test generation: run a spec with the engine's input provider.
  async function gen(code, spec) {
    const an = E.analyzeInputs(code);
    const prov = E.makeProvider(an, spec);
    const inputs = [];
    let out = "", error = null;
    const R = E.createRuntime({ stdin: [], write: (x) => { out += x; }, nextInput: (n, t) => { const v = prov.next(n, t); if (v !== null) inputs.push(v); return v; } });
    try { await new AsyncFunction("R", E.compile(code).js)(R); } catch (e) { error = E.describe(e, R).message; }
    return { inputs, out, error, counts: prov.counts };
  }
  async function genAll(code) {
    const an = E.analyzeInputs(code);
    const probe = await gen(code, { kind: "typical", seed: 1 });
    const specs = E.planTests(an, probe.counts);
    const res = [];
    for (const s of specs) res.push(Object.assign({ name: s.name }, await gen(code, s)));
    return { an, res };
  }
  const exById = (id) => EXAMPLES.find((x) => x.id === id);
  {
    const { an, res } = await genAll(rain.code);
    expect("gen rainfall: 365 inputs", res[0].inputs.length === 365, res[0].inputs.length);
    expect("gen rainfall: finds the 15-day drought boundary", an.globalNums.includes(15) && res.some((r) => /First 15/.test(r.name) && /There was a drought/.test(r.out)) && res.some((r) => /First 14/.test(r.name) && /no drought/.test(r.out)), res.map((r) => r.name));
    expect("gen rainfall: no errors", res.every((r) => !r.error), res.filter((r) => r.error));
  }
  {
    const { an, res } = await genAll(exById("validation").code);
    expect("gen validation: loop seen as validation", an.vars[0].loop && an.vars[0].loop.role === "validate");
    const bad = res.filter((r) => /^Invalid/.test(r.name));
    expect("gen validation: invalid -1 and 101 then a valid mark", bad.length === 2 && bad[0].inputs[0] === "-1" && bad[1].inputs[0] === "101" && bad.every((r) => r.inputs.length === 2 && /Invalid mark/.test(r.out)), bad);
    expect("gen validation: boundaries 0 and 100", ["0", "100"].every((v) => res.some((r) => r.inputs.join() === v)));
  }
  {
    const { res } = await genAll(exById("totals").code);
    const zero = res.find((r) => r.name === "All inputs 0");
    expect("gen totals: count 0 exposes division by zero", zero && /Division by zero/.test(zero.error || ""), zero);
    expect("gen totals: count controls how many numbers are read", res[0].inputs.length === Number(res[0].inputs[0]) + 1, res[0].inputs);
  }
  {
    const { res } = await genAll(exById("grades").code);
    expect("gen grades: sweeps the CASE boundaries", res.some((r) => r.inputs.join() === "79,80,81") && res.some((r) => r.inputs.join() === "49,50,51"), res.map((r) => r.inputs.join()));
  }
  {
    const code = ["DECLARE N, Total : INTEGER", "Total <- 0", "INPUT N", "WHILE N <> -1 DO", "  Total <- Total + N", "  INPUT N", "ENDWHILE", "OUTPUT Total"].join("\n");
    const { an, res } = await genAll(code);
    expect("gen sentinel: detected", an.vars[0].loop && an.vars[0].loop.role === "sentinel");
    expect("gen sentinel: stop value straight away", res.some((r) => r.inputs.join() === "-1" && r.out === "0\n"),res.map((r) => r.inputs.join()));
    expect("gen sentinel: every run ends", res.every((r) => !r.error && r.inputs[r.inputs.length - 1] === "-1"), res);
  }
  expect("gen random flagged", E.analyzeInputs(exById("guess").code).usesRandom === true);

  // Performance smoke test.
  const t0 = Date.now();
  const perf = await runSafe("DECLARE i, s : INTEGER\ns <- 0\nFOR i <- 1 TO 1000000\ns <- s + i MOD 7\nNEXT i\nOUTPUT s");
  expect("perf", !perf.error, perf.error);
  console.log(`1e6 loop iterations: ${Date.now() - t0} ms`);

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
