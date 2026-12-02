// Writes each example's tests as Codeforces-style files:
// tests/cases/<example>/01.in, 01.out, ...   Usage: node tools/export-tests.js
const fs = require("fs"), path = require("path");
const { EXAMPLES } = require("../js/examples.js");
for (const ex of EXAMPLES.filter((e) => e.tests)) {
  const dir = path.join(__dirname, "..", "tests", "cases", ex.id);
  fs.mkdirSync(dir, { recursive: true });
  const index = [];
  ex.tests.forEach((t, i) => {
    const n = String(i + 1).padStart(2, "0");
    fs.writeFileSync(path.join(dir, `${n}.in`), t.input + "\n");
    fs.writeFileSync(path.join(dir, `${n}.out`), t.expected + "\n");
    index.push(`${n}  ${t.name}`);
  });
  fs.writeFileSync(path.join(dir, "README.txt"), `Tests for the "${ex.title}" example (one value per line in .in, exact expected output in .out)\n\n${index.join("\n")}\n`);
  console.log(`${ex.id}: ${ex.tests.length} tests written to ${path.relative(process.cwd(), dir)}`);
}
