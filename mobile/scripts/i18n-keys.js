/** Lists every string the app wraps in t(), tx() or tr() (used by test-editor.js to check ur.ts). */
const fs = require('fs'), path = require('path');
const files = [];
(function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (!/generated/.test(p)) walk(p); } else if (/\.tsx?$/.test(f)) files.push(p); } })(path.join(__dirname, '..', 'src'));
const keys = new Set();
const re = /\b(?:t|tx|tr)\(\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g;
const re2 = /\b(?:t|tx|tr)\(\s*[^'"()]+ \? ('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*") : ('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g;
const ev = (s) => eval(s);
for (const f of files) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(re)) keys.add(ev(m[1]));
  for (const m of s.matchAll(re2)) { keys.add(ev(m[1])); keys.add(ev(m[2])); }
  for (const m of s.matchAll(/toggle\('\w+', ('(?:[^'\\]|\\.)*'), ('(?:[^'\\]|\\.)*')\)/g)) { keys.add(ev(m[1])); keys.add(ev(m[2])); }
  // The welcome tour and What's new keep their text in lists (title: / body:) and translate it when drawing.
  if (/WelcomeTour|whatsNew/.test(f)) for (const m of s.matchAll(/\b(?:title|body): ('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g)) keys.add(ev(m[1]));
}
module.exports = [...keys].sort();
if (require.main === module) console.log(JSON.stringify(module.exports, null, 1));
