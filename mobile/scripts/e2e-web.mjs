#!/usr/bin/env node
/*
 * End-to-end check of the main flows in the app's web build (see docs/TESTING.md).
 *   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] node scripts/e2e-web.mjs /tmp/pseudoide-web
 * Exits 1 if any check fails.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const root = process.argv[2] || '/tmp/pseudoide-web';
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, 'index.html');
  r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream' });
  r.end(fs.readFileSync(f));
}).listen(5811);

// Full Chromium (channel 'chromium', not the headless shell) with this flag runs the engine's sandboxed iframe in its own
// process, so an endless loop can't freeze the page, like on a phone where the engine has its own WebView.
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chromium' }), args: ['--enable-features=IsolateSandboxedIframes'] });
const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, colorScheme: 'dark' });
const p = await ctx.newPage();
const pageErrors = [];
p.on('pageerror', (e) => pageErrors.push(e.message));
let failed = 0;
const check = (name, ok) => { console.log(`${ok ? '  ✓' : '  ✗'} ${name}`); if (!ok) failed++; };
const body = () => p.locator('body').innerText();
const editor = p.locator('textarea[aria-label="Code editor"]');
const tab = (name) => p.getByRole('tab', { name, exact: true });
const run = async (ms = 1200) => { await p.getByRole('button', { name: 'Run' }).click(); await p.waitForTimeout(ms); };

await p.goto('http://localhost:5811/');
await p.waitForTimeout(1500);
check('welcome tour shows on first launch', /Welcome to PseudoIDE/.test(await body()));
await p.getByRole('button', { name: 'Skip' }).click();
await p.waitForTimeout(1500);
check('live check says No problems', /No problems/.test(await body()));

await run();
check('runs the welcome example with the Input tab', /Hello, Ada!/.test(await body()) && /Finished/.test(await body()));

await tab('Input').click();
await p.getByLabel('Program input').fill('');
await run(800);
await p.getByLabel('Answer for INPUT').fill('Sam');
await p.getByRole('button', { name: 'Send' }).click();
await p.waitForTimeout(400);
await p.getByLabel('Answer for INPUT').fill('12');
await p.getByRole('button', { name: 'Send' }).click();
await p.waitForTimeout(800);
check('interactive INPUT', /Hello, Sam!/.test(await body()) && /In 4 year/.test(await body()));

await tab('Code').click();
await editor.fill('DECLARE X : INTEGER\nX ← 0\nWHILE TRUE DO\n    X ← X + 1\nENDWHILE');
await run(1200);
const alive = await Promise.race([p.evaluate(() => true), new Promise((r) => setTimeout(() => r(false), 3000))]);
check('page stays responsive during an endless loop', alive === true);
await p.getByRole('button', { name: 'Stop' }).click();
await p.waitForTimeout(800);
check('Stop ends the loop', /Stopped/.test(await body()));

await tab('Code').click();
await editor.fill('DECLARE A : ARRAY[1:3] OF INTEGER\nA[1] ← 1\nA[5] ← 2');
await run();
check('runtime error names the line', /line 3/i.test(await body()) && /out of range/i.test(await body()));

await tab('Code').click();
await editor.fill('FOR I ← 1 TO 100000\n    OUTPUT I\nNEXT I');
await run(3000);
check('a program that prints a lot finishes and stays responsive', /Finished/.test(await body()));

await tab('Code').click();
await editor.fill('IF X > 1 THEN\n    OUTPUT X');
await p.waitForTimeout(1500);
check('live check finds an unclosed IF', /Line 1: IF on line 1 is never closed/.test(await body()));

await editor.fill('X <- 5');
await p.waitForTimeout(300);
check('<- becomes ←', (await editor.inputValue()) === 'X ← 5');
await p.getByLabel('Undo').click();
await p.waitForTimeout(300);
check('undo restores the previous code', (await editor.inputValue()) !== 'X ← 5');

// ----- the website's tools in the app (added 2026-12-06)
const more = async (label) => {
  await p.getByLabel(/^More:/).click(); await p.waitForTimeout(400);
  await p.getByText(label, { exact: true }).click(); await p.waitForTimeout(1200);
};
const back = async () => { await p.goBack(); await p.waitForTimeout(800); };
const nav = (name) => p.getByRole('tab', { name }).last();

await editor.fill('DECLARE N : INTEGER\nINPUT N\nIF N > 5\n  THEN\n    OUTPUT "big"\n  ELSE\n    OUTPUT "small"\nENDIF');
await p.waitForTimeout(600);
await more('Flowchart');
check('flowchart screen opens', /Pinch to zoom/.test(await body()));
await back();

await editor.fill('DECLARE T : INTEGER\nT ← 0\nFOR I ← 1 TO 3\n    T ← T + I\nNEXT I\nOUTPUT T');
await p.waitForTimeout(600);
await more('Debug and trace table');
await p.waitForTimeout(800);
await p.getByLabel(/^Step: run one line/).click(); await p.waitForTimeout(600);
check('debugger pauses and steps', /Paused on line/.test(await body()));
await p.getByLabel('Stop debugging').click(); await p.waitForTimeout(600);
await tab('Code').click();

await editor.fill('OPENFILE "Notes.txt" FOR WRITE\nWRITEFILE "Notes.txt", "hello"\nCLOSEFILE "Notes.txt"');
await run();
await more('Files (1)');
check('a file a program writes shows in Files', /Notes\.txt/.test(await body()));
await back();

await nav('Examples').click(); await p.waitForTimeout(800);
await p.getByText('Rainfall statistics', { exact: true }).click(); await p.waitForTimeout(1200);
await more('Tests (10)');
await p.getByRole('button', { name: 'Run all' }).click(); await p.waitForTimeout(9000);
check('an example brings its tests and they all pass', /10 \/ 10|10\/10|All 10/.test(await body()) || ((await body()).match(/Accepted/g) || []).length >= 10);
await back();

await more('New note');
await p.getByText('Preview', { exact: true }).click(); await p.waitForTimeout(500);
check('a Markdown note previews', /My notes/.test(await body()));

await nav('Account').click(); await p.waitForTimeout(800);
await p.getByRole('button', { name: 'اردو' }).click(); await p.waitForTimeout(600);
check('the app switches to Urdu', /ترتیبات/.test(await body()));
await p.getByRole('button', { name: 'English' }).click(); await p.waitForTimeout(600);
check('and back to English', /settings/i.test(await body()) && !/ترتیبات/.test(await body()));

check('skipping the tour does not also show What\'s new', !/Got it/.test(await body()));
await p.getByRole('button', { name: "What's new" }).click(); await p.waitForTimeout(600);
check("Account → What's new lists the new features", /Programs or notes/.test(await body()) && /Show me/.test(await body()));
if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/app-whatsnew.png` });
await p.getByRole('button', { name: 'Got it' }).click(); await p.waitForTimeout(400);
check("What's new closes", !/Got it/.test(await body()));

// Select several programs and delete them together (confirm() is the web build's stand-in for the native alert).
p.once('dialog', (d) => d.accept());
await nav('Programs').click(); await p.waitForTimeout(800);
await p.getByRole('button', { name: 'Select programs' }).click(); await p.waitForTimeout(400);
const boxes = p.getByRole('checkbox');
const nBefore = await boxes.count();
// The oldest two, so the open note stays open for the tablet check below.
await boxes.nth(nBefore - 1).click(); await boxes.nth(nBefore - 2).click(); await p.waitForTimeout(300);
check('select mode ticks programs', /2 selected/.test(await body()));
await p.getByRole('button', { name: 'Delete 2 selected programs' }).click(); await p.waitForTimeout(800);
check('several programs are deleted together', nBefore >= 3 && !/selected/.test(await body()) &&
  (await p.getByRole('button', { name: 'Select programs' }).click().then(() => p.waitForTimeout(300)).then(() => boxes.count())) === nBefore - 2);
await p.getByRole('button', { name: 'Done' }).click(); await p.waitForTimeout(300);
// + asks whether to make a pseudocode program or a Markdown note.
await p.getByText('New program or note', { exact: true }).last().click(); await p.waitForTimeout(400);
check('+ offers a program or a note', /Pseudocode program/.test(await body()) && /Markdown note/.test(await body()));
await p.getByText('Markdown note', { exact: true }).last().click(); await p.waitForTimeout(800);
check('Markdown note opens a new .md file', /notes(-\d+)?\.md/.test(await body()) || (await p.locator('input[value$=".md"]').count()) > 0);

await p.setViewportSize({ width: 1024, height: 768 }); await p.waitForTimeout(800);
await nav('Code').click(); await p.waitForTimeout(800);
await p.getByText('Write', { exact: true }).click(); await p.waitForTimeout(400);
// Wide screens drop the Code button from Code / Input / Output / Debug: the code is always on screen.
check('tablet layout shows the code and the output together', (await editor.isVisible()) && (await tab('Output').isVisible()) && (await tab('Code').count()) === 0);
await p.setViewportSize({ width: 360, height: 640 }); await p.waitForTimeout(600);

check('no page errors', pageErrors.length === 0);
if (pageErrors.length) console.log(pageErrors.join('\n'));
await browser.close();
server.close();
console.log(failed ? `${failed} check(s) failed` : 'All web checks passed');
process.exit(failed ? 1 : 0);
