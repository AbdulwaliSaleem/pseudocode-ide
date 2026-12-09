// Local testing only: an in-memory stand-in for the Supabase client used by js/classroom.js.
// Open http://localhost:5791/?mock=supabase to use it (localhost only). Nothing is saved:
// reloading the page starts again with an empty database. It copies the row level security
// rules only roughly, and it can't reproduce PostgREST errors (such as ambiguous embeds), so
// check real queries against the live REST API too (see docs/development.md).
(() => {
  const db = window.__db = { profiles: [], classes: [], class_members: [], assignments: [], submissions: [], user_progress: [], feedback: [], user_programs: [] };
  const users = window.__users = {};
  let session = null;
  const listeners = [];
  const uid = () => Math.random().toString(36).slice(2, 10);
  const now = () => new Date().toISOString();
  const emit = (ev) => listeners.forEach((f) => f(ev, session));
  const me = () => session && session.user.id;
  // A token shaped like a Supabase JWT, so api/buddy.js can tell who is asking (tools/dev/billing-mock.js).
  const sess = (u) => ({ user: u, access_token: "mock." + btoa(JSON.stringify({ sub: u.id })).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_") + ".x" });
  // Free plan (migration 008): with `node tools/serve.js --mock-pay` the plan lives in the dev server; without it
  // every check says yes, like the live site while monetization is off.
  async function bill(op, body) {
    try {
      const r = await fetch("/api/dev-billing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op, uid: me(), ...body }) });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  }
  const limitErr = async (what, ctx) => { const j = await bill("check", { what, ...ctx }); return j && j.error ? j.error : null; };
  const todayStart = () => new Date().toISOString().slice(0, 10);
  const auth = {
    onAuthStateChange(f) { listeners.push(f); return { data: { subscription: { unsubscribe() {} } } }; },
    async getSession() { return { data: { session } }; },
    async signUp({ email, password, options }) {
      if (users[email]) return { error: { message: "User already registered" } };
      const u = { id: uid(), email, user_metadata: options.data };
      const d = options.data || {};
      db.profiles.push({ id: u.id, email, full_name: d.full_name || [d.first_name, d.last_name].filter(Boolean).join(" "), username: d.username ? String(d.username).toLowerCase() : null, first_name: d.first_name || "", last_name: d.last_name || "", country: d.country || "", role: options.data.role === "teacher" ? "teacher" : "student", created_at: now() });
      users[email] = { u, password };
      session = sess(u);
      setTimeout(() => emit("SIGNED_IN"));
      return { data: { session, user: u } };
    },
    async signInWithPassword({ email, password }) {
      const m = users[email];
      if (!m || m.password !== password) return { error: { message: "Invalid login credentials" } };
      session = sess(m.u);
      setTimeout(() => emit("SIGNED_IN"));
      return { data: { session } };
    },
    async signOut() { session = null; setTimeout(() => emit("SIGNED_OUT")); return {}; },
    async resetPasswordForEmail() { return {}; },
    async updateUser() { return {}; },
  };
  const prof = (id) => db.profiles.find((p) => p.id === id);
  function visible(t, r) {
    const u = me();
    if (t === "classes") return r.teacher_id === u || db.class_members.some((m) => m.class_id === r.id && m.student_id === u);
    return true;
  }
  function embed(t, r, s) {
    const o = Object.assign({}, r);
    if (t === "classes") {
      if (/class_members\(count\)/.test(s)) o.class_members = [{ count: db.class_members.filter((m) => m.class_id === r.id).length }];
      if (/assignments\(count\)/.test(s)) o.assignments = [{ count: db.assignments.filter((a) => a.class_id === r.id).length }];
      if (/profiles[(!]/.test(s)) o.profiles = { full_name: (prof(r.teacher_id) || {}).full_name };
    }
    if (t === "class_members" && /profiles[(!]/.test(s)) { const p = prof(r.student_id) || {}; o.profiles = { full_name: p.full_name, email: p.email }; }
    if (t === "assignments" && /submissions\(count\)/.test(s)) o.submissions = [{ count: db.submissions.filter((x) => x.assignment_id === r.id).length }];
    return o;
  }
  class Q {
    constructor(t) { this.t = t; this.f = []; this.op = "select"; }
    select(s) { if (this.op === "select") this.s = s || "*"; return this; }
    eq(k, v) { this.f.push((r) => r[k] === v); return this; }
    in(k, vs) { this.f.push((r) => vs.includes(r[k])); return this; }
    order() { return this; }
    insert(row) { this.op = "insert"; this.row = row; return this; }
    upsert(row) { this.op = "upsert"; this.row = row; return this; }
    delete() { this.op = "delete"; return this; }
    update(row) { this.op = "update"; this.row = row; return this; }
    maybeSingle() { this.one = true; return this; }
    single() { this.one = true; return this; }
    then(a, b) { return this.run().then(a, b); }
    async run() {
      await new Promise((r) => setTimeout(r, 60));
      const T = db[this.t];
      if (this.op === "insert") {
        const r = Object.assign({ id: uid(), created_at: now() }, this.row);
        if (this.t === "classes") { if (prof(me()).role !== "teacher") return { error: { message: "new row violates row-level security policy" } }; r.join_code = uid().slice(0, 6).toUpperCase(); }
        // The plan triggers of migration 008.
        if (this.t === "classes") { const e = await limitErr("class_create", { count: T.filter((x) => x.teacher_id === me()).length }); if (e) return { error: e }; }
        if (this.t === "assignments") { const e = await limitErr("task_create", { count: T.filter((x) => x.class_id === r.class_id && String(x.created_at).slice(0, 10) === todayStart()).length }); if (e) return { error: e }; }
        T.push(r);
        return { data: this.one ? r : [r] };
      }
      if (this.op === "upsert") {
        // The phone app stores { v, programs, deleted, files }; a bare array is counted too (same as migration 008).
        const progs = (d) => (Array.isArray(d) ? d : d && Array.isArray(d.programs) ? d.programs : null);
        if (this.t === "user_programs" && progs(this.row.data)) {
          const old = T.find((x) => x.user_id === this.row.user_id);
          const e = await limitErr("programs", { count: progs(this.row.data).length, before: old && progs(old.data) ? progs(old.data).length : 0 });
          if (e) return { error: e };
        }
        const i = this.t === "user_progress" || this.t === "user_programs" ? T.findIndex((x) => x.user_id === this.row.user_id) : T.findIndex((x) => x.assignment_id === this.row.assignment_id && x.student_id === this.row.student_id);
        if (i >= 0) T[i] = Object.assign(T[i], this.row); else T.push(Object.assign({ id: uid() }, this.row));
        return { data: null };
      }
      const rows = T.filter((r) => this.f.every((f) => f(r)) && visible(this.t, r));
      if (this.op === "update") {
        if (this.t === "profiles" && rows.some((r) => r.id !== me())) return { error: { message: "permission denied" } };
        rows.forEach((r) => Object.assign(r, this.row)); return { data: null };
      }
      if (this.op === "delete") { rows.forEach((r) => T.splice(T.indexOf(r), 1)); return { data: null }; }
      const out = rows.map((r) => embed(this.t, r, this.s));
      return { data: this.one ? out[0] || null : out };
    }
  }
  window.__sbMock = {
    auth,
    from: (t) => new Q(t),
    // Profile pictures (migration 006): kept as blob: URLs in memory.
    storage: {
      from: () => ({
        async upload(path, blob) { (window.__files = window.__files || {})[path] = URL.createObjectURL(blob); return { data: { path } }; },
        getPublicUrl(path) { return { data: { publicUrl: (window.__files || {})[path] || "" } }; },
        async remove(paths) { paths.forEach((p) => { if (window.__files) delete window.__files[p]; }); return { data: [] }; },
      }),
    },
    async rpc(name, args) {
      if (name === "my_plan") {
        const j = me() ? await bill("plan", { classes: db.classes.filter((c) => c.teacher_id === me()).length }) : null;
        return { data: j || { enabled: false, pro: false } };
      }
      if (name === "consume_feature") { const j = await bill("consume", { feature: args.p_feature }); return { data: j || { allowed: true, source: "off" } }; }
      if (name === "class_results") {
        const c = db.classes.find((x) => x.id === args.p_class && x.teacher_id === me());
        if (!c) return { error: { message: "Only the teacher of this class can export its results." } };
        const j = await bill("plan", {});
        if (j && j.enabled && !j.pro) return { error: { message: "Exporting grades is part of PseudoIDE Pro.", details: "plan_limit:export" } };
        const rows = [];
        db.assignments.filter((a) => a.class_id === c.id).forEach((a) => db.submissions.filter((s) => s.assignment_id === a.id).forEach((s) => {
          const p = prof(s.student_id) || {};
          rows.push({ student: p.full_name, username: p.username, task: a.title, passed: s.passed, total: s.total, score: s.score, out_of: s.out_of, handed_in: s.updated_at });
        }));
        return { data: rows };
      }
      if (name === "username_available") return { data: /^[a-z0-9_.]{3,20}$/.test(String(args.p_username).trim().toLowerCase()) && !db.profiles.some((p) => p.username === String(args.p_username).trim().toLowerCase()) };
      if (name === "email_for_login") {
        const l = String(args.p_login).trim();
        if (l.includes("@")) return { data: l };
        const p = db.profiles.find((x) => x.username === l.toLowerCase());
        return { data: p && users[p.email] && users[p.email].password === args.p_password ? p.email : null };
      }
      if (name === "set_my_username") {
        const u = String(args.p_username).trim().toLowerCase();
        if (!/^[a-z0-9_.]{3,20}$/.test(u)) return { error: { message: "Usernames are 3 to 20 letters, numbers, dots or underscores" } };
        if (db.profiles.some((p) => p.username === u && p.id !== me())) return { error: { message: "That username is taken" } };
        prof(me()).username = u;
        return { data: u };
      }
      // Public profiles (migration 007 section 4): public fields only, never email.
      const pub = (x) => x && { id: x.id, full_name: x.full_name, username: x.username || null, avatar_url: x.avatar_url || null, bio: x.bio || null, role: x.role };
      const inCls = (cid, id) => db.classes.some((c) => c.id === cid && c.teacher_id === id) || db.class_members.some((m) => m.class_id === cid && m.student_id === id);
      if (name === "class_people") {
        if (!inCls(args.p_class, me())) return { error: { message: "You are not in this class." } };
        const c = db.classes.find((x) => x.id === args.p_class);
        return { data: [pub(prof(c.teacher_id)), ...db.class_members.filter((m) => m.class_id === c.id).map((m) => pub(prof(m.student_id)))] };
      }
      if (name === "public_profile") {
        const shared = db.classes.filter((c) => inCls(c.id, me()) && inCls(c.id, args.p_user)).map((c) => c.name);
        if (args.p_user !== me() && !shared.length) return { data: null };
        return { data: Object.assign(pub(prof(args.p_user)), { classes: shared }) };
      }
      if (name === "new_join_code") {
        const k = db.classes.find((x) => x.id === args.p_class && x.teacher_id === me());
        if (!k) return { error: { message: "Only the teacher of this class can change its code." } };
        k.join_code = uid().slice(0, 6).toUpperCase();
        return { data: k.join_code };
      }
      const c = db.classes.find((x) => x.join_code === String(args.p_code).trim().toUpperCase());
      if (!c) return { error: { message: "No class has that code" } };
      if (c.archived) return { error: { message: "This class is closed. Ask your teacher." } };
      if (!db.class_members.some((m) => m.class_id === c.id && m.student_id === me())) {
        const e = await limitErr("class_students", { count: db.class_members.filter((m) => m.class_id === c.id).length, uid: c.teacher_id });
        if (e) return { error: e };
      }
      if (!db.class_members.some((m) => m.class_id === c.id && m.student_id === me())) db.class_members.push({ class_id: c.id, student_id: me(), joined_at: now() });
      return { data: { id: c.id, name: c.name } };
    },
  };
})();
