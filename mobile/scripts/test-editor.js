#!/usr/bin/env node
/*
 * Tests the editor's pure logic (src/editor/highlight.ts, src/editor/history.ts) in Node, by compiling the
 * TypeScript on the fly with Babel (already installed with Expo).   npm run test:editor
 */
const fs = require("fs");
const path = require("path");
const Module = require("module");
const assert = require("assert");
const babel = require("@babel/core");

Module._extensions[".ts"] = (mod, filename) => {
  const { code } = babel.transformSync(fs.readFileSync(filename, "utf8"), {
    filename, babelrc: false, configFile: false,
    presets: [require.resolve("@babel/preset-typescript")],
    plugins: [require.resolve("@babel/plugin-transform-modules-commonjs")],
  });
  mod._compile(code, filename);
};
const resolveTs = (p) => require.resolve(path.join(__dirname, "..", "src", p + ".ts"));
const { tokenizeLine, tokenize } = require(resolveTs("editor/highlight"));
const { History, GROUP_MS } = require(resolveTs("editor/history"));
const { EXAMPLES } = require(resolveTs("engine/generated/examples"));

let pass = 0;
const ok = (name) => { pass++; console.log("  ✓ " + name); };

// Tokens always join back to the original text (the overlay must line up with the TextInput exactly).
for (const e of EXAMPLES) {
  for (const line of e.code.split("\n")) assert.strictEqual(tokenizeLine(line).map((t) => t.text).join(""), line);
}
assert.strictEqual(tokenize("a\n\nb").length, 3);
ok("tokens rebuild every example line exactly");

const kinds = (line) => tokenizeLine(line).filter((t) => t.text.trim()).map((t) => `${t.kind}:${t.text.trim()}`);
assert.deepStrictEqual(kinds('OUTPUT "Hi" // x'), ["io:OUTPUT", "str:\"Hi\"", "com:// x"]);
assert.deepStrictEqual(kinds("Total ← Total + 1"), ["id:Total", "as:←", "id:Total", "op:+", "num:1"]);
assert.deepStrictEqual(kinds("DECLARE A : ARRAY[1:5] OF INTEGER"), ["kw:DECLARE", "id:A", "delim::", "ty:ARRAY", "delim:[", "num:1", "delim::", "num:5", "delim:]", "kw:OF", "ty:INTEGER"]);
assert.deepStrictEqual(kinds("IF X MOD 2 = 0 AND TRUE THEN"), ["kw:IF", "id:X", "op:MOD", "num:2", "op:=", "num:0", "op:AND", "num:TRUE", "kw:THEN"]);
assert.deepStrictEqual(kinds("N ← LENGTH(S)"), ["id:N", "as:←", "fn:LENGTH", "delim:(", "id:S", "delim:)"]);
assert.deepStrictEqual(kinds('S ← "unclosed'), ["id:S", "as:←", "str:\"unclosed"]);
ok("colours keywords, IO, types, builtins, strings, numbers, comments");

{
  const h = new History("a");
  h.record("ab", 1000); h.record("abc", 1000 + GROUP_MS / 2); // merged: one typing step
  assert.strictEqual(h.undo(), "a");
  assert.strictEqual(h.redo(), "abc");
  h.record("abcd", 10000); h.record("abcde", 20000);         // two separate steps
  assert.strictEqual(h.undo(), "abcd");
  h.record("X", 30000);                                       // new edit drops redo
  assert.strictEqual(h.canRedo, false);
  assert.strictEqual(h.undo(), "abcd");
  h.record("k1", 40000, true); h.record("k2", 40001, true);   // forced steps never merge
  assert.strictEqual(h.undo(), "k1");
  ok("undo/redo groups typing, forces inserts, drops redo on new edits");
}
{
  const h = new History("0");
  for (let i = 1; i <= 500; i++) h.record(String(i), i * 10000);
  let n = 0; while (h.undo() !== null) n++;
  assert.ok(n < 500 && n >= 150);
  ok("history is capped");
}
console.log(`Editor tests: ${pass} passed`);
