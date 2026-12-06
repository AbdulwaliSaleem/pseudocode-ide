#!/usr/bin/env node
/*
 * End-to-end checks of the account features in the web build, against a fake Supabase (scripts/dev/fake-supabase.mjs):
 * sign in, programs backed up to the account, joining a class and handing in, a teacher's class view, Report a problem.
 * Build the web app with EXPO_PUBLIC_SUPABASE_URL=http://fake-sb.local EXPO_PUBLIC_SUPABASE_ANON_KEY=anon (docs/TESTING.md).
 *   PLAYWRIGHT=/path/to/playwright/index.mjs [CHROME=/path/to/chrome] node scripts/e2e-accounts.mjs /tmp/pseudoide-web
 * Exits 1 if any check fails.
 */
import fs from 'fs';
import http from 'http';
import path from 'path';

import { mockSupabase, signIn } from './dev/fake-supabase.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT || 'playwright');
const root = process.argv[2] || '/tmp/pseudoide-web';
const server = http.createServer((q, r) => {
  let f = path.join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, 'index.html');
  r.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.html') ? 'text/html' : 'application/octet-stream' });
  r.end(fs.readFileSync(f));
}).listen(5812);
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chromium' }), args: ['--enable-features=IsolateSandboxedIframes'] });
let failed = 0;
const check = (name, ok) => { console.log(`${ok ? '  ✓' : '  ✗'} ${name}`); if (!ok) failed++; };

async function open(role) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  const fake = await mockSupabase(p, role);
  await p.goto('http://localhost:5812/'); await p.waitForTimeout(1500);
  await p.getByRole('button', { name: 'Skip' }).click(); await p.waitForTimeout(800);
  return { p, errors, ...fake, body: () => p.locator('body').innerText(), ctx };
}

// ----- student: backup, class, hand in, report
{
  const { p, db, errors, body, ctx } = await open('student');
  db.user_programs = [{ user_id: 's-1', data: { v: 1, programs: [{ id: 'r1', name: 'cloud.pseudo', code: 'OUTPUT "from the cloud"', input: '', updatedAt: 1 }], deleted: {}, files: {} } }];
  await signIn(p, 's@x.com'); await p.waitForTimeout(2000);
  check('student signs in', /Ali Raza/.test(await body()));
  check('programs are backed up', /backed up to your account/.test(await body()) && db.user_programs[0].data.programs.length >= 1);
  await p.locator('a[role=tab][href="/"]').click(); await p.waitForTimeout(1000);
  check('a program from the account comes to the phone', /from the cloud/.test(await body()));

  await p.locator('a[role=tab][href="/account"]').click(); await p.waitForTimeout(600);
  await p.getByText('My classes', { exact: true }).click(); await p.waitForTimeout(1500);
  check('student sees the class and its task', /Year 10 CS/.test(await body()) && /Double it/.test(await body()));
  await p.getByRole('button', { name: 'Start' }).click(); await p.waitForTimeout(1200);
  await p.getByLabel('Code editor').fill('DECLARE N : INTEGER\nINPUT N\nOUTPUT N * 2\n'); await p.waitForTimeout(400);
  await p.getByLabel(/^Practice question:/).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Hand in to your teacher' }).click(); await p.waitForTimeout(4000);
  check('hand-in runs the tests and saves', db.submissions.some((s) => s.passed === 2 && s.total === 2));

  await p.goto('http://localhost:5812/report'); await p.waitForTimeout(1500);
  await p.getByLabel('What went wrong').fill('The Run button is too small'); await p.getByRole('button', { name: 'Send' }).click(); await p.waitForTimeout(1500);
  check('Report a problem sends the message', db.feedback.some((f) => /too small/.test(f.message)));
  check('no page errors (student)', errors.length === 0);
  if (errors.length) console.log(errors.join('\n'));
  await ctx.close();
}

// ----- teacher: class view and results
{
  const { p, db, errors, body, ctx } = await open('teacher');
  await signIn(p, 't@x.com');
  await p.getByText('My classes', { exact: true }).click(); await p.waitForTimeout(1500);
  check('teacher sees the class and its join code', /Year 10 CS/.test(await body()) && /AB12CD/.test(await body()));
  db.submissions.push({ assignment_id: 'a-1', student_id: 's-1', code: 'OUTPUT 1', passed: 1, total: 2, score: null, out_of: null, updated_at: '2026-02-03T10:00:00Z' });
  await p.getByText('Year 10 CS').click(); await p.waitForTimeout(1500);
  await p.getByText('Double it').click(); await p.waitForTimeout(1500);
  check('teacher sees each student’s test results', /Ali Raza/.test(await body()) && /1\/2 tests/.test(await body()));
  check('no page errors (teacher)', errors.length === 0);
  await ctx.close();
}

await browser.close();
server.close();
console.log(failed ? `${failed} check(s) failed` : 'All account checks passed');
process.exit(failed ? 1 : 0);
