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
// The app's "@/x" import alias points at src/x.
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...rest) {
  if (req.startsWith("@/")) req = path.join(__dirname, "..", "src", req.slice(2));
  return origResolve.call(this, req, ...rest);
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

// Every theme copied from the website must keep all text readable (WCAG AA, 4.5:1).
{
  const { THEMES, contrast } = require(resolveTs("theme/colors"));
  assert.ok(THEMES.length >= 10, "themes were copied from js/themes.js");
  for (const { id, palette: c } of THEMES) {
    const texts = { text: c.text, text2: c.text2, muted: c.muted, gutter: c.gutter, ...Object.fromEntries(Object.entries(c.syntax).map(([k, v]) => ["syntax." + k, v])) };
    for (const [name, col] of Object.entries(texts)) {
      // Code colours and line numbers only sit on the code background; UI text sits on panels too.
      for (const bg of /^(syntax|gutter)/.test(name) ? [c.codeBg] : [c.codeBg, c.panel]) {
        assert.ok(contrast(col, bg) >= 4.5, `${id}: ${name} ${col} on ${bg} is ${contrast(col, bg).toFixed(2)}:1`);
      }
    }
    assert.ok(contrast(c.onAccent, c.accentBtn) >= 4.5, `${id}: button text ${contrast(c.onAccent, c.accentBtn).toFixed(2)}:1`);
  }
  ok(`all ${THEMES.length} themes pass WCAG AA contrast`);
}

// Share links must open on the website (js/app.js unpack: "u" + base64url of UTF-8 JSON).
{
  const { shareUrl } = require(resolveTs("lib/shareLink"));
  const p = { code: 'OUTPUT "café ← ✓"\nOUTPUT 1', input: "5\n6", name: "x.pseudo" };
  for (const code of [p.code, p.code + "a", p.code + "ab"]) {
    const url = shareUrl({ ...p, code });
    const m = /#p=u([\w-]+)$/.exec(url);
    assert.ok(m, url);
    const json = Buffer.from(m[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    assert.deepStrictEqual(JSON.parse(json), { c: code, i: p.input, n: p.name });
  }
  ok("share links decode the way the website reads them");
}

// Program backup merge (src/lib/programMerge.ts): newest wins, deletions stick, edits after a delete win.
{
  const { mergeBackups, sameBackup } = require(resolveTs("lib/programMerge"));
  const P = (id, t, code = id) => ({ id, updatedAt: t, code });
  const local = { v: 1, programs: [P("a", 5, "new"), P("b", 1), P("d", 9)], deleted: { c: 4 }, files: { "x.txt": "phone" } };
  const remote = { v: 1, programs: [P("a", 3, "old"), P("c", 2), P("e", 7), P("d", 2)], deleted: { d: 5, b: 3 }, files: { "x.txt": "cloud", "y.txt": "1" } };
  const m = mergeBackups(local, remote);
  assert.deepStrictEqual(m.programs.map((p) => p.id + ":" + p.code), ["a:new", "d:d", "e:e"]);
  assert.deepStrictEqual(m.deleted, { c: 4, b: 3 });
  assert.deepStrictEqual(m.files, { "x.txt": "phone", "y.txt": "1" });
  assert.ok(sameBackup(m, mergeBackups(m, m)));
  assert.deepStrictEqual(mergeBackups(local, null).programs.length, 3);
  assert.deepStrictEqual(Object.keys(mergeBackups({ ...local, deleted: { old: 1 } }, null, 1 + 91 * 864e5).deleted), []);
  ok("program backups merge (newest wins, deletions stick)");
}

// Task due reminders: a day before, else an hour before, else none.
{
  const { remindAt } = require(resolveTs("lib/remindAt"));
  const H = 36e5, now = 1e12;
  assert.strictEqual(remindAt(now + 30 * H, now), now + 6 * H);
  assert.strictEqual(remindAt(now + 5 * H, now), now + 4 * H);
  assert.strictEqual(remindAt(now + H / 2, now), null);
  ok("task reminders are timed a day or an hour before");
}

// Every string the app translates has its Urdu (src/i18n/ur.ts), with the same {placeholders}.
{
  const keys = require("./i18n-keys");
  const { UR } = require(resolveTs("i18n/ur"));
  const missing = keys.filter((k) => !(k in UR));
  assert.deepStrictEqual(missing, [], "Add Urdu for: " + JSON.stringify(missing));
  const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
  for (const [k, v] of Object.entries(UR)) assert.strictEqual(ph(v), ph(k), "placeholders differ: " + k);
  assert.ok(keys.length > 300);
  ok(`Urdu covers all ${keys.length} app strings`);
}

// Screen reader basics on every screen (docs/ACCESSIBILITY.md): buttons have a role, inputs and switches a label.
{
  const files = [];
  (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (f.endsWith(".tsx")) files.push(p); } })(path.join(__dirname, "..", "src"));
  const bad = [];
  for (const f of files) {
    const s = fs.readFileSync(f, "utf8");
    const at = (i) => `${path.relative(path.join(__dirname, ".."), f)}:${s.slice(0, i).split("\n").length}`;
    // The attributes of each <Tag ...>, read up to the first ">" outside braces (so arrows and comparisons are fine).
    const tags = (name) => {
      const out = [];
      for (let i = s.indexOf("<" + name); i >= 0; i = s.indexOf("<" + name, i + 1)) {
        if (/\w/.test(s[i + name.length + 1])) continue;
        let d = 0, j = i + name.length + 1;
        for (; j < s.length; j++) { const ch = s[j]; if (ch === "{") d++; else if (ch === "}") d--; else if (ch === ">" && d === 0) break; }
        out.push({ i, attrs: s.slice(i + name.length + 1, j) });
      }
      return out;
    };
    // The sheet body only stops taps reaching the backdrop; the gutter is hidden on purpose (see CodeEditor).
    for (const t of tags("Pressable")) {
      if (!t.attrs.includes("accessibilityRole") && !/onPress=\{\(\) => \{\}\}|accessible=\{false\}/.test(t.attrs)) bad.push(at(t.i) + " Pressable without accessibilityRole");
    }
    for (const name of ["TextInput", "Switch", "Toggle"]) {
      for (const t of tags(name)) if (!t.attrs.includes("accessibilityLabel") && !t.attrs.includes("{...props}")) bad.push(at(t.i) + ` ${name} without accessibilityLabel`);
    }
  }
  assert.deepStrictEqual(bad, []);
  ok(`buttons, inputs and switches are labelled for screen readers (${files.length} files)`);
}

console.log(`Editor tests: ${pass} passed`);
