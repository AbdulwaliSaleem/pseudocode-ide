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

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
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

check('no page errors', pageErrors.length === 0);
if (pageErrors.length) console.log(pageErrors.join('\n'));
await browser.close();
server.close();
console.log(failed ? `${failed} check(s) failed` : 'All web checks passed');
process.exit(failed ? 1 : 0);
