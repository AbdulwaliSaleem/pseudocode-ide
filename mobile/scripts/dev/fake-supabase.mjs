// A small fake Supabase (REST and Auth) for scripts/e2e-accounts.mjs. Only what the app uses; data lives in `db`.
export async function mockSupabase(p, role) {
  const uid = role === 'teacher' ? 't-1' : 's-1';
  const db = {
    profiles: [{ id: 't-1', full_name: 'Ms Khan', email: 't@x.com', role: 'teacher' }, { id: 's-1', full_name: 'Ali Raza', email: 's@x.com', role: 'student' }],
    classes: [{ id: 'c-1', name: 'Year 10 CS', join_code: 'AB12CD', teacher_id: 't-1', created_at: '2026-01-01' }],
    class_members: [{ class_id: 'c-1', student_id: 's-1', joined_at: '2026-01-02' }],
    assignments: [{ id: 'a-1', class_id: 'c-1', title: 'Double it', question: 'Input a number and output double it.', starter: '// answer\n', tests: [{ name: 'Five', input: '5', expected: '10' }, { name: 'Zero', input: '0', expected: '0' }], mark_scheme: [], due_at: null, created_at: '2026-01-03' }],
    submissions: [],
    user_programs: [],
    feedback: [],
  };
  const log = [];
  await p.route('http://fake-sb.local/**', async (r) => {
    const req = r.request(); const url = new URL(req.url()); const path = url.pathname; const m = req.method();
    const hdr = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' };
    const json = (body, status = 200) => r.fulfill({ status, headers: hdr, contentType: 'application/json', body: JSON.stringify(body) });
    if (m === 'OPTIONS') return r.fulfill({ status: 200, headers: hdr });
    log.push(m + ' ' + path + url.search);
    if (path === '/auth/v1/token') return json({ access_token: 'tok', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: 'r', user: { id: uid, email: role[0] + '@x.com', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01' } });
    if (path.startsWith('/auth/')) return json({});
    if (path === '/rest/v1/rpc/join_class') { const body = JSON.parse(req.postData()); return body.p_code === 'AB12CD' ? json({ id: 'c-1', name: 'Year 10 CS' }) : json({ message: 'No class has that code', code: 'P0001' }, 400); }
    if (path === '/rest/v1/rpc/email_for_login') return json(null);
    // Public profiles (migration 007 section 4): only public fields, never email
    const pub = (x) => x && { id: x.id, full_name: x.full_name, username: x.username ?? null, avatar_url: x.avatar_url ?? null, bio: x.bio ?? null, role: x.role };
    if (path === '/rest/v1/rpc/class_people') { const cid = JSON.parse(req.postData()).p_class; const c = db.classes.find((x) => x.id === cid); return json([pub(db.profiles.find((x) => x.id === c.teacher_id)), ...db.class_members.filter((m) => m.class_id === cid).map((m) => pub(db.profiles.find((x) => x.id === m.student_id)))]); }
    if (path === '/rest/v1/rpc/public_profile') { const id = JSON.parse(req.postData()).p_user; const x = db.profiles.find((pp) => pp.id === id); return json(x ? { ...pub(x), classes: db.classes.filter((c) => c.teacher_id === id || db.class_members.some((m) => m.class_id === c.id && m.student_id === id)).map((c) => c.name) } : null); }
    if (path === '/rest/v1/rpc/new_join_code') { const c = db.classes.find((x) => x.id === JSON.parse(req.postData()).p_class); c.join_code = 'ZZ99XX'; return json('ZZ99XX'); }
    if (path === '/rest/v1/rpc/set_my_username') {
      const u = JSON.parse(req.postData()).p_username;
      if (u === 'taken') return json({ message: 'That username is taken', code: 'P0001' }, 400);
      db.profiles.find((x) => x.id === uid).username = u; return json(u);
    }
    // Profile pictures (migration 006)
    if (path.startsWith('/storage/v1/object/avatars/') && m === 'POST') { db.avatars = { ...(db.avatars || {}), [path.slice(27)]: true }; return json({ Key: path.slice(19) }); }
    if (path === '/storage/v1/object/avatars' && m === 'DELETE') { const names = JSON.parse(req.postData() || '{}').prefixes || []; names.forEach((n) => delete (db.avatars || {})[n]); return json([]); }
    const table = path.replace('/rest/v1/', '');
    const single = (req.headers()['accept'] || '').includes('vnd.pgrst.object');
    if (m === 'GET') {
      let rows = db[table] ?? [];
      if (table === 'profiles') rows = rows.filter((x) => x.id === uid);
      if (table === 'classes') rows = rows.map((c) => ({ ...c, class_members: [{ count: db.class_members.filter((x) => x.class_id === c.id).length }], assignments: [{ count: db.assignments.filter((x) => x.class_id === c.id).length }], profiles: { full_name: 'Ms Khan' } }));
      if (table === 'class_members') rows = rows.map((x) => ({ ...x, profiles: db.profiles.find((pp) => pp.id === x.student_id) }));
      if (table === 'assignments') rows = rows.map((a) => ({ ...a, submissions: [{ count: db.submissions.filter((s) => s.assignment_id === a.id).length }] }));
      if (table === 'submissions') { const sid = url.searchParams.get('student_id'); const aid = url.searchParams.get('assignment_id'); rows = rows.filter((s) => (!sid || 'eq.' + s.student_id === sid) && (!aid || 'eq.' + s.assignment_id === aid)); }
      if (table === 'user_progress') return json(single ? null : []);
      if (table === 'user_programs') { const row = db.user_programs[0]; return json(single ? row ?? null : row ? [row] : []); }
      return json(single ? rows[0] ?? null : rows);
    }
    if (m === 'POST') {
      const body = JSON.parse(req.postData() || '{}');
      const rows = Array.isArray(body) ? body : [body];
      if (table === 'user_programs') { db.user_programs = [rows[0]]; return json(single ? rows[0] : rows, 201); }
      if (table === 'submissions') { for (const x of rows) { db.submissions = db.submissions.filter((s) => !(s.assignment_id === x.assignment_id && s.student_id === x.student_id)); db.submissions.push(x); } }
      else if (table === 'classes') { const c = { id: 'c-' + Date.now(), join_code: 'NEW123', created_at: '2026-02-01', ...rows[0] }; db.classes.push(c); return json(single ? c : [c], 201); }
      else if (table === 'assignments') { db.assignments.push({ id: 'a-' + Date.now(), created_at: '2026-02-02', ...rows[0] }); }
      else if (db[table]) db[table].push(...rows);
      return json(single ? rows[0] : rows, 201);
    }
    if (m === 'PATCH') {
      const body = JSON.parse(req.postData() || '{}');
      if (table === 'profiles') Object.assign(db.profiles.find((x) => x.id === uid), body);
      else if (db[table] && url.searchParams.get('id')) { const row = db[table].find((x) => 'eq.' + x.id === url.searchParams.get('id')); if (row) Object.assign(row, body); }
      return json([], 200);
    }
    if (m === 'DELETE') return json([], 200);
    return json([]);
  });
  return { db, log };
}
export async function signIn(p, email) {
  await p.locator('a[role=tab][href="/account"]').click(); await p.waitForTimeout(800);
  await p.getByPlaceholder('you@example.com').fill(email);
  await p.getByPlaceholder('Password').fill('secret12');
  await p.getByRole('button', { name: /^Sign in$/ }).click(); await p.waitForTimeout(1500);
}
