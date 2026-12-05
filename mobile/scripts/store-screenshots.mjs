#!/usr/bin/env node
/*
 * Makes the Play Store phone screenshots (1080×1920) by driving the app's web build in Chrome.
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
const shot = (p, name) => p.screenshot({ path: path.join(out, name + '.png') });
const editor = (p) => p.locator('textarea[aria-label="Code editor"]');
// Scroll the editor back to the top after filling it (filling leaves the caret at the end).
const toTop = (p) => p.evaluate(() => document.querySelectorAll('div').forEach((d) => { if (d.scrollTop) d.scrollTop = 0; }));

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
await p.locator('a[role=tab][href="/buddy"]').click();
await p.waitForTimeout(600);
await p.getByText("Why doesn't my code work?").click();
await p.waitForTimeout(1200);
await shot(p, '07-buddy');
await p.getByRole('tab', { name: /Examples/ }).click();
await p.waitForTimeout(600);
await shot(p, '04-examples');
await p.getByText('Syntax guide', { exact: true }).click();
await p.waitForTimeout(800);
await p.mouse.wheel(0, 900);
await p.waitForTimeout(500);
await shot(p, '05-guide');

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

await browser.close();
server.close();
console.log('Screenshots written to', out);
