#!/usr/bin/env node
/*
 * Makes the Play Store phone screenshots (1080×1920) and tablet screenshots (1920×1080, wide layout) by driving the
 * app's web build in Chrome.
 * The web build runs the same screens and the same engine (HiddenWebView.web.tsx), so it is a close match for
 * Android. Retake on a real phone before launch if anything looks different there.
 *
 *   npx expo export --platform web --output-dir /tmp/pseudoide-web     (needs: npx expo install react-native-web)
 *   PLAYWRIGHT=/path/to/playwright/index.mjs node scripts/store-screenshots.mjs /tmp/pseudoide-web
 *
 * Writes store/screenshots/raw/*.png. Then run scripts/store-frames.py to add the captions.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const root = process.argv[2] || '/tmp/pseudoide-web';
const out = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'store', 'screenshots', 'raw');
fs.mkdirSync(out, { recursive: true });

const types = { '.js': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.ttf': 'font/ttf' };
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, 'index.html');
  r.writeHead(200, { 'Content-Type': types[path.extname(f)] || 'application/octet-stream' });
  r.end(fs.readFileSync(f));
}).listen(5810);

const CODE = `// Sort the scores, highest first
DECLARE Scores : ARRAY[1:5] OF INTEGER
DECLARE Temp : INTEGER
DECLARE Swapped : BOOLEAN
DECLARE I : INTEGER

FOR I ← 1 TO 5
    INPUT Scores[I]
NEXT I

REPEAT
    Swapped ← FALSE
    FOR I ← 1 TO 4
        IF Scores[I] < Scores[I + 1] THEN
            Temp ← Scores[I]
            Scores[I] ← Scores[I + 1]
            Scores[I + 1] ← Temp
            Swapped ← TRUE
        ENDIF
    NEXT I
UNTIL NOT Swapped

FOR I ← 1 TO 5
    OUTPUT I, ". ", Scores[I]
NEXT I`;

const BUDDY_ANSWER = "Hoo, good question. Your array is `Marks[1:5]`, but the loop on line 4 goes up to **6**. On the last turn the program tries to use `Marks[6]`, which doesn't exist.\n\nChange the loop so it stops at the last index:\n```\nFOR I ← 1 TO 5\n```\nRun it again and the total will work.";

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
async function session(scheme) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: scheme });
  const p = await ctx.newPage();
  // A fixed buddy answer for the screenshot (the real one comes from Gemini through the website).
  await p.route('**/api/buddy', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: BUDDY_ANSWER }) }));
  await p.goto('http://localhost:5810/');
  await p.waitForTimeout(1500);
  return p;
}
// Wait for any "Badge earned" banner to go away first, so it isn't in the picture.
const shot = async (p, name) => {
  await p.getByText('See badges').first().waitFor({ state: 'hidden', timeout: 12000 }).catch(() => {});
  await p.screenshot({ path: path.join(out, name + '.png') });
};
const editor = (p) => p.locator('textarea[aria-label="Code editor"]');
// Scroll the editor back to the top after filling it (filling leaves the caret at the end).
const toTop = (p) => p.evaluate(() => document.querySelectorAll('div').forEach((d) => { if (d.scrollTop) d.scrollTop = 0; }));

const EXAM = { title: 'Year 10 mock, Paper 2', score: 21, outOf: 28, scheme: 'given', unclear: [],
  summary: 'A strong paper. Definitions are precise and the trace table is correct. The 15-mark program loses marks for not validating the input and not outputting the average.',
  improve: ['Validate each mark with a REPEAT … UNTIL loop', 'Output every value the question asks for', 'Use meaningful variable names'],
  questions: [
    { number: '1(a)', marks: 2, awarded: 2, answer: 'Range check: the mark must be between 0 and 100', points: [{ point: 'Names a suitable check', marks: 1, awarded: 1 }, { point: 'Explains it for this data', marks: 1, awarded: 1 }], comment: 'Both points made clearly.' },
    { number: '1(b)', marks: 4, awarded: 3, answer: 'Trace table with Count, Total and Output', points: [], comment: 'One row of the Total column is wrong.' },
    { number: '2', marks: 3, awarded: 3, answer: 'Linear search with a flag', points: [], comment: 'Correct and efficient.' },
    { number: '3', marks: 15, awarded: 10, answer: 'Program to total and average 30 marks', points: [], comment: 'Totals are right; input is not validated and the average is never output.' },
    { number: '4', marks: 4, awarded: 3, answer: 'Explains a function vs a procedure', points: [], comment: 'Needs an example of a return value.' },
  ] };

// A signed-in teacher, so the Classes and Mark an exam screens can be shown (fake Supabase, as in the e2e tests).
const { mockSupabase, signIn } = await import('./dev/fake-supabase.mjs');

const p = await session('dark');
await shot(p, '00-welcome');
await p.getByRole('button', { name: 'Skip' }).click();
await editor(p).fill(CODE);
await p.getByRole('tab', { name: 'Input', exact: true }).click();
await p.getByLabel('Program input').fill('64\n92\n78\n85');
await p.getByRole('tab', { name: 'Code', exact: true }).click();
await p.waitForTimeout(1200);
await editor(p).evaluate((el) => { el.setSelectionRange(0, 0); el.blur(); });
await toTop(p);
await p.waitForTimeout(300);
await shot(p, '01-code');
await p.getByRole('button', { name: 'Run' }).click();
await p.waitForTimeout(800);
await p.getByLabel('Answer for INPUT').fill('71');
await p.getByRole('button', { name: 'Send' }).click();
await p.waitForTimeout(800);
await shot(p, '02-output');
await p.getByRole('tab', { name: 'Code', exact: true }).click();
await editor(p).fill('DECLARE Marks : ARRAY[1:5] OF INTEGER\nDECLARE Total : INTEGER\nTotal ← 0\nFOR I ← 1 TO 6\n    Marks[I] ← I * 10\n    Total ← Total + Marks[I]\nNEXT I\nOUTPUT "Total: ", Total');
await p.waitForTimeout(400);
await p.getByRole('button', { name: 'Run' }).click();
await p.waitForTimeout(1000);
await shot(p, '03-error');

// Debugger and trace table, a few steps in
const more = async (label) => { await p.getByLabel(/^More:/).click(); await p.waitForTimeout(400); await p.getByText(label, { exact: true }).click(); await p.waitForTimeout(1200); };
await p.getByRole('tab', { name: 'Code', exact: true }).click();
await editor(p).fill('DECLARE Total : INTEGER\nDECLARE Count : INTEGER\nTotal ← 0\nFOR Count ← 1 TO 4\n    Total ← Total + Count * 10\nNEXT Count\nOUTPUT "Total: ", Total');
await p.waitForTimeout(600);
await more('Debug and trace table');
for (let i = 0; i < 7; i++) { await p.getByLabel(/^Step: run one line/).click(); await p.waitForTimeout(350); }
await shot(p, '04-debugger');
await p.getByLabel('Stop debugging').click(); await p.waitForTimeout(500);
await p.getByRole('tab', { name: 'Code', exact: true }).click();

// Flowchart
await editor(p).fill('DECLARE Mark : INTEGER\nINPUT Mark\nIF Mark >= 50\n  THEN\n    OUTPUT "Pass"\n  ELSE\n    OUTPUT "Try again"\nENDIF');
await p.waitForTimeout(600);
await more('Flowchart');
await p.waitForTimeout(800);
await shot(p, '05-flowchart');
await p.goBack(); await p.waitForTimeout(800);

await p.locator('a[role=tab][href="/buddy"]').click();
await p.waitForTimeout(600);
await p.getByText("Why doesn't my code work?").click();
await p.waitForTimeout(1200);
await shot(p, '06-buddy');

// Teacher: Mark an exam result
{
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  const t = await ctx.newPage();
  await mockSupabase(t, 'teacher');
  await t.route('**/api/buddy', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ result: EXAM }) }));
  await t.goto('http://localhost:5810/'); await t.waitForTimeout(1500);
  await t.getByRole('button', { name: 'Skip' }).click(); await t.waitForTimeout(600);
  await signIn(t, 't@x.com');
  await t.getByText('My classes', { exact: true }).click(); await t.waitForTimeout(1500);
  await t.getByRole('button', { name: /Mark an exam/ }).click(); await t.waitForTimeout(1200);
  await t.getByLabel('Exam questions').fill('Year 10 mock, Paper 2');
  await t.getByLabel("Student's answers").fill('(photos of the answer sheets)');
  await t.getByRole('button', { name: 'Mark it' }).click(); await t.waitForTimeout(1500);
  await t.getByRole('button', { name: /Question 1\(a\)/ }).click(); await t.waitForTimeout(400);
  await shot(t, '07-exam');
  await ctx.close();
}

const l = await session('light');
await l.getByRole('button', { name: 'Skip' }).click();
await editor(l).fill(CODE);
await l.waitForTimeout(1200);
await editor(l).evaluate((el) => { el.setSelectionRange(0, 0); el.blur(); });
await toTop(l);
await l.waitForTimeout(300);
await shot(l, '06-light');
await l.locator('a[role=tab][href="/account"]').click();
await l.waitForTimeout(800);
await l.getByText('Theme', { exact: true }).evaluate((el) => el.scrollIntoView({ block: 'start' }));
await l.waitForTimeout(400);
await shot(l, '08-themes');

// Tablet (1920×1080): the wide layout with the code and its output side by side, and the flowchart.
{
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2, hasTouch: true, colorScheme: 'dark' });
  const t = await ctx.newPage();
  await t.goto('http://localhost:5810/'); await t.waitForTimeout(1500);
  await t.getByRole('button', { name: 'Skip' }).click(); await t.waitForTimeout(600);
  await editor(t).fill(CODE);
  await t.getByRole('tab', { name: 'Input', exact: true }).click();
  await t.getByLabel('Program input').fill('64\n92\n78\n85\n71');
  await t.getByRole('button', { name: 'Run' }).click(); await t.waitForTimeout(1200);
  await t.getByRole('tab', { name: 'Output', exact: true }).click(); await t.waitForTimeout(500);
  await editor(t).evaluate((el) => { el.setSelectionRange(0, 0); el.blur(); });
  await toTop(t); await t.waitForTimeout(300);
  await shot(t, 'tablet-1-code');
  await t.locator('a[role=tab][href="/buddy"]').click(); await t.waitForTimeout(600);
  await t.route('**/api/buddy', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ answer: BUDDY_ANSWER }) }));
  await t.getByText("Why doesn't my code work?").click(); await t.waitForTimeout(1200);
  await shot(t, 'tablet-2-buddy');
  await ctx.close();
}

await browser.close();
server.close();
console.log('Screenshots written to', out);
