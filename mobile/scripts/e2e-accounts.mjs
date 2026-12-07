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
// A 4×3 red PNG for the profile picture upload.
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAQAAAADCAIAAAA7ljmRAAAAEElEQVR4nGP8z4AATAy4OAAmdgEF5PO41QAAAABJRU5ErkJggg==';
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
  db.classes[0].description = 'Bring your notes on Monday';
  db.classes.push({ id: 'c-9', name: 'Old Year 9', join_code: 'OLD999', teacher_id: 't-1', created_at: '2025-01-01', archived: true });
  await p.getByText('My classes', { exact: true }).click(); await p.waitForTimeout(1500);
  check('student sees the class and its task', /Year 10 CS/.test(await body()) && /Double it/.test(await body()));
  check('student sees the class description but not archived classes', /Bring your notes on Monday/.test(await body()) && !/Old Year 9/.test(await body()));
  // Classmates and their profiles (migration 007 section 4)
  db.profiles.push({ id: 's-2', full_name: 'Sara Malik', email: 'sara@x.com', role: 'student', username: 'sara.m', bio: 'I like sorting algorithms' });
  db.class_members.push({ class_id: 'c-1', student_id: 's-2', joined_at: '2026-01-04' });
  await p.getByRole('button', { name: 'Classmates' }).click(); await p.waitForTimeout(1200);
  check('a student sees their classmates (not themselves)', /Classmates \(1\)/.test(await body()) && (await p.getByRole('button', { name: "See Sara Malik's profile" }).count()) === 1);
  await p.getByRole('button', { name: "See Sara Malik's profile" }).click(); await p.waitForTimeout(1500);
  check('a classmate’s profile shows their bio and shared class but no email', /I like sorting algorithms/.test(await body()) && /@sara\.m/.test(await body()) && /Classes you share/.test(await body()) && !/sara@x\.com/.test(await body()));
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/app-person.png` });
  check('a classmate’s profile can be reported', (await p.getByRole('button', { name: 'Report this profile' }).count()) === 1);
  await p.goBack(); await p.waitForTimeout(1500);
  await p.getByRole('button', { name: 'Start' }).click(); await p.waitForTimeout(1200);
  await p.getByLabel('Code editor').fill('DECLARE N : INTEGER\nINPUT N\nOUTPUT N * 2\n'); await p.waitForTimeout(400);
  await p.getByLabel(/^Practice question:/).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Hand in to your teacher' }).click(); await p.waitForTimeout(4000);
  check('hand-in runs the tests and saves', db.submissions.some((s) => s.passed === 2 && s.total === 2));

  // Edit profile (migration 006)
  await p.goto('http://localhost:5812/account'); await p.waitForTimeout(2500);
  await p.getByRole('button', { name: 'Edit profile' }).click(); await p.waitForTimeout(1000);
  await p.getByLabel('Username').fill('taken'); await p.getByRole('button', { name: 'Save' }).click(); await p.waitForTimeout(800);
  check('a taken username is refused', /That username is taken/.test(await body()));
  await p.getByLabel('Username').fill('ali.r'); await p.getByLabel('Bio').fill('Year 10, likes loops');
  await p.getByLabel('Last name').fill('Raza Khan');
  await p.getByRole('button', { name: 'Save' }).click(); await p.waitForTimeout(2500);
  const me = db.profiles.find((x) => x.id === 's-1');
  check('Edit profile saves name, username and bio', me.username === 'ali.r' && me.bio === 'Year 10, likes loops' && me.full_name === 'Ali Raza Khan');
  check('the Account tab shows the new bio and username', /likes loops/.test(await body()) && /@ali\.r/.test(await body()));
  await p.getByRole('button', { name: 'Edit profile' }).click(); await p.waitForTimeout(800);
  await p.getByRole('button', { name: 'Add a picture' }).click(); await p.waitForTimeout(500);
  const chooser = p.waitForEvent('filechooser', { timeout: 5000 }).catch(() => null);
  await p.getByRole('button', { name: 'Choose a photo' }).click();
  const fc = await chooser;
  if (fc) await fc.setFiles({ name: 'me.png', mimeType: 'image/png', buffer: Buffer.from(PNG, 'base64') });
  await p.waitForTimeout(2500);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/app-profile.png` });
  check('a profile picture uploads', !!fc && !!db.avatars?.['s-1/avatar.jpg'] && /avatars\/s-1\/avatar\.jpg\?v=/.test(me.avatar_url || ''));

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
  db.profiles.find((x) => x.id === 's-1').bio = 'Loves loops';
  await p.getByText('Year 10 CS').click(); await p.waitForTimeout(1500);
  check('the class list shows a student’s bio with a Report option', /Loves loops/.test(await body()) && (await p.getByRole('button', { name: 'Report this profile' }).count()) === 1);
  await p.getByRole('button', { name: 'Report this profile' }).click(); await p.waitForTimeout(400);
  await p.getByText('Offensive bio or name', { exact: true }).click(); await p.waitForTimeout(1200);
  check('reporting a profile saves it for the owner', db.feedback.some((f) => /^\[Report: profile\] Offensive bio/.test(f.message) && /s-1/.test(f.message)));
  await p.getByText('Double it').click(); await p.waitForTimeout(1500);
  await p.getByRole('link', { name: "See Ali Raza's profile" }).click(); await p.waitForTimeout(1500);
  check('a teacher opens a student’s profile from the results', /Loves loops/.test(await body()) && /Year 10 CS/.test(await body()) && !/s@x\.com/.test(await body()));
  await p.goBack(); await p.waitForTimeout(1500);
  check('teacher sees each student’s test results', /Ali Raza/.test(await body()) && /1\/2 tests/.test(await body()));
  // Mark an exam (api/buddy.js mode "exam", faked here)
  let examBody = null;
  await p.route('**/api/buddy', async (r) => {
    examBody = JSON.parse(r.request().postData() || '{}');
    await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ result: { title: 'Mock Paper 2', score: 4, outOf: 6, scheme: 'written', unclear: [], summary: 'A fair attempt.', improve: ['Set totals to 0'],
      questions: [{ number: '1(a)', marks: 2, awarded: 2, answer: 'Range check', points: [{ point: 'Names a check', marks: 1, awarded: 1 }, { point: 'Explains it', marks: 1, awarded: 1 }], comment: 'Good.' },
        { number: '1(b)', marks: 4, awarded: 2, answer: 'Loop without a total', points: [], comment: 'Total never set to 0.' }] } }) });
  });
  await p.goto('http://localhost:5812/classes'); await p.waitForTimeout(2500);
  await p.getByRole('button', { name: /Mark an exam/ }).click(); await p.waitForTimeout(1000);
  await p.getByRole('button', { name: 'Mark it' }).click(); await p.waitForTimeout(300);
  check('exam marking asks for the questions first', /Add the exam questions first/.test(await body()));
  await p.getByLabel('Exam questions').fill('1(a) Name a validation check [2]\n1(b) Total 30 marks [4]');
  await p.getByLabel("Student's answers").fill('1(a) range check\n1(b) FOR I <- 1 TO 30 ...');
  await p.getByRole('button', { name: 'Mark it' }).click(); await p.waitForTimeout(1500);
  check('the exam is sent without a mark scheme', examBody?.mode === 'exam' && /validation/.test(examBody.questions.text) && !examBody.scheme.text);
  check('the teacher sees the total and each question', /4 \/ 6 · 67%/.test(await body()) && /1\(b\)/.test(await body()) && /2\/4/.test(await body()));
  await p.getByRole('button', { name: /Question 1\(a\)/ }).click(); await p.waitForTimeout(300);
  check('a question opens to show its marking points', /Names a check/.test(await body()));
  await p.getByRole('button', { name: 'Report this marking' }).click(); await p.waitForTimeout(400);
  await p.getByText('Wrong or misleading', { exact: true }).click(); await p.waitForTimeout(1200);
  check('AI marking can be reported from the result', db.feedback.some((f) => /^\[Report: AI answer\] Wrong or misleading/.test(f.message) && /Mock Paper 2/.test(f.message)) && /Reported\. Thank you/.test(await body()));
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/app-exam.png` });
  // New task, written by the buddy (api/buddy.js mode "practice" with the teacher's brief, faked here)
  await p.unroute('**/api/buddy');
  let taskBody = null;
  await p.route('**/api/buddy', async (r) => {
    taskBody = JSON.parse(r.request().postData() || '{}');
    await r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ task: { title: 'Canteen prices', marks: 5, question: 'Input a price and output it doubled.', starter: '// canteen\n',
      solution: 'DECLARE N : INTEGER\nINPUT N\nOUTPUT N * 2', tests: [{ name: 'Seven', input: '7', expected: 'wrong' }, { name: 'Zero', input: '0', expected: '' }], markScheme: [{ point: 'Inputs the price', marks: 2 }, { point: 'Outputs it doubled', marks: 3 }] } }) });
  });
  await p.goto('http://localhost:5812/classes'); await p.waitForTimeout(2500);
  await p.getByText('Year 10 CS').click(); await p.waitForTimeout(1500);
  await p.getByRole('button', { name: 'New task' }).click(); await p.waitForTimeout(1000);
  check('New task offers Write it with AI', /Write it with AI/.test(await body()));
  await p.getByRole('radio', { name: '1D arrays' }).click();
  await p.getByLabel('Your idea (optional)').fill('a school canteen');
  await p.getByRole('button', { name: 'Write the task' }).click(); await p.waitForTimeout(2500);
  check('the task request carries the topic and the teacher’s idea', taskBody?.mode === 'practice' && taskBody.topic === 'arrays' && taskBody.brief === 'a school canteen');
  check('the AI task fills the form', (await p.getByLabel('Title').inputValue()) === 'Canteen prices' && /\[3\] Outputs it doubled/.test(await p.getByLabel('Mark scheme').inputValue()));
  check('the AI tests are checked by running the model answer', /The 2 tests the buddy wrote will be used\. Their expected outputs were checked/.test(await body()));
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/app-ai-task.png` });
  await p.getByRole('button', { name: 'Set the task' }).click(); await p.waitForTimeout(2000);
  const made = db.assignments.find((a) => a.title === 'Canteen prices');
  check('the AI task is set with the checked expected outputs', !!made && made.tests[0].expected.trim() === '14' && made.tests[1].expected.trim() === '0' && made.mark_scheme.length === 2);
  // Class settings and editing a task (migration 007)
  db.classes.push({ id: 'c-2', name: 'Year 11 CS', join_code: 'YY11ZZ', teacher_id: 't-1', created_at: '2026-01-05' });
  await p.goto('http://localhost:5812/classes'); await p.waitForTimeout(2500);
  await p.getByText('Year 10 CS', { exact: true }).click(); await p.waitForTimeout(1500);
  await p.getByRole('button', { name: 'Class settings' }).click(); await p.waitForTimeout(800);
  await p.getByLabel('Class name').fill('Year 10 CS Blue');
  await p.getByLabel('Description').fill('Paper 2 practice, tasks every Monday');
  await p.getByRole('button', { name: 'Save', exact: true }).click(); await p.waitForTimeout(1500);
  const c1 = db.classes.find((x) => x.id === 'c-1');
  check('class settings rename the class and save a description', c1.name === 'Year 10 CS Blue' && c1.description === 'Paper 2 practice, tasks every Monday' && /tasks every Monday/.test(await body()));
  await p.getByText('Double it').click(); await p.waitForTimeout(1500);
  await p.getByRole('button', { name: 'Edit task' }).click(); await p.waitForTimeout(800);
  check('Edit task opens the task without the AI box', (await p.getByLabel('Title').inputValue()) === 'Double it' && !/Write it with AI/.test(await body()) && /keeps its 2 tests/.test(await body()));
  await p.getByLabel('Title').fill('Double it (v2)');
  await p.getByRole('radio', { name: 'In a week' }).click();
  await p.getByRole('button', { name: 'Save changes' }).click(); await p.waitForTimeout(1500);
  const a1 = db.assignments.find((x) => x.id === 'a-1');
  check('editing a task saves the title and due date and keeps its tests', a1.title === 'Double it (v2)' && !!a1.due_at && a1.tests.length === 2);
  await p.getByText('Double it (v2)').click(); await p.waitForTimeout(1500);
  await p.getByRole('button', { name: 'Copy to another class' }).click(); await p.waitForTimeout(1200);
  await p.getByText('Year 11 CS', { exact: true }).last().click(); await p.waitForTimeout(1500);
  check('a task can be copied to another class', db.assignments.some((x) => x.class_id === 'c-2' && x.title === 'Double it (v2)' && x.tests.length === 2));
  c1.archived = true;
  await p.goto('http://localhost:5812/classes'); await p.waitForTimeout(2500);
  check('archived classes are folded away on the teacher’s list', /Archived classes \(1\)/.test(await body()) && !/Year 10 CS Blue/.test(await body()));
  await p.getByText('Archived classes (1)').click(); await p.waitForTimeout(400);
  await p.getByText('Year 10 CS Blue', { exact: true }).click(); await p.waitForTimeout(1500);
  check('an archived class says so', /This class is archived/.test(await body()));
  await p.getByRole('button', { name: 'Class settings' }).click(); await p.waitForTimeout(800);
  if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/app-class-settings.png` });
  await p.getByRole('button', { name: 'Unarchive this class' }).click(); await p.waitForTimeout(1500);
  check('a class can be unarchived', c1.archived === false);
  check('no page errors (teacher)', errors.length === 0);
  if (errors.length) console.log(errors.join('\n'));
  await ctx.close();
}

await browser.close();
server.close();
console.log(failed ? `${failed} check(s) failed` : 'All account checks passed');
process.exit(failed ? 1 : 0);
