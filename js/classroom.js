// Accounts and classrooms, backed by Supabase.
// Teachers create classes, share a join code and set tasks (a question, starter code,
// tests and an optional mark scheme). Students join with the code, open a task, and
// submit: their code is run on the task's tests (and marked by the AI when there is a
// mark scheme), and the teacher sees every student's result.
(() => {
  let host = null, sb = null, cfg = undefined, user = null, profile = null, view = "home", ctx = {}, busy = false;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem("pide." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem("pide." + k, JSON.stringify(v)); } catch { /* full */ } },
  };
  const when = (t) => t ? new Date(t).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  const X = '<svg class="i" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  const initials = (n) => (String(n || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("") || "?").toUpperCase();
  const isTeacher = () => profile && profile.role === "teacher";

  // ------------------------------------------------------------------ setup
  async function config() {
    if (cfg !== undefined) return cfg;
    try { const r = await fetch("/api/config"); cfg = r.ok ? (await r.json()).supabase : null; } catch { cfg = null; }
    return cfg;
  }
  async function client() {
    if (sb) return sb;
    const c = await config();
    if (!c) return null;
    const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    sb = createClient(c.url, c.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    sb.auth.onAuthStateChange(async (event, session) => {
      user = session ? session.user : null;
      if (event === "PASSWORD_RECOVERY") { view = "recover"; openModal(); }
      await loadProfile();
      renderButton();
      if (!$("#classModal").hidden) render();
    });
    const { data } = await sb.auth.getSession();
    user = data.session ? data.session.user : null;
    await loadProfile();
    return sb;
  }
  async function loadProfile() {
    if (!user) { profile = null; return; }
    const { data } = await sb.from("profiles").select("id, email, full_name, role").eq("id", user.id).maybeSingle();
    profile = data || { id: user.id, email: user.email, full_name: (user.user_metadata || {}).full_name || "", role: (user.user_metadata || {}).role === "teacher" ? "teacher" : "student" };
  }

  // ------------------------------------------------------------------ chrome
  function renderButton() {
    const b = $("#btnAccount");
    if (!b) return;
    if (profile) {
      b.innerHTML = `<span class="acc-av ${isTeacher() ? "t" : "s"}">${esc(initials(profile.full_name || profile.email))}</span>`;
      b.title = `${profile.full_name || profile.email} · ${isTeacher() ? "Teacher" : "Student"} · Classroom`;
    } else {
      b.innerHTML = '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
      b.title = "Sign in · Classroom";
    }
    renderTaskBar();
  }
  function openModal() { $("#classModal").hidden = false; render(); }
  function closeModal() { $("#classModal").hidden = true; }
  async function open(v) {
    if (host.closeMenus) host.closeMenus();
    view = v || (view === "recover" ? "recover" : "home");
    $("#classModal").hidden = false;
    $("#classBody").innerHTML = '<div class="cl-empty"><div class="spinner"></div></div>';
    const c = await client().catch(() => null);
    if (!c) { $("#classBody").innerHTML = `<div class="cl-empty"><b>Accounts aren't switched on yet.</b><p>The site owner needs to connect Supabase (SUPABASE_URL and SUPABASE_ANON_KEY in Vercel).</p></div>`; return; }
    render();
  }
  function setHead(title, sub, back) {
    $("#classTitle").innerHTML = (back ? `<button class="cl-back" data-go="${back}" title="Back"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>` : "") + esc(title);
    $("#classSub").textContent = sub || "";
  }
  const msg = (text, err) => { const m = $("#clMsg"); if (m) { m.textContent = text || ""; m.classList.toggle("err", !!err); } };

  async function render() {
    if (!user) return renderAuth();
    if (view === "recover") return renderRecover();
    if (isTeacher()) {
      if (view === "class") return renderClass();
      if (view === "assign") return renderResults();
      if (view === "new") return renderNew();
      return renderTeacherHome();
    }
    return renderStudentHome();
  }

  // ------------------------------------------------------------------ sign in / sign up
  function renderAuth(mode) {
    mode = mode || ctx.authMode || "in";
    ctx.authMode = mode;
    setHead(mode === "up" ? "Create your account" : mode === "reset" ? "Reset your password" : "Sign in", "Teachers set tasks and see results. Students join a class with a code and hand in their answers.");
    const up = mode === "up", reset = mode === "reset";
    $("#classBody").innerHTML = `<form class="cl-auth" autocomplete="on">
      ${up ? `<div class="cl-role"><label><input type="radio" name="role" value="student" checked><b>Student</b><small>Join classes and hand in tasks</small></label>
        <label><input type="radio" name="role" value="teacher"><b>Teacher</b><small>Create classes and see results</small></label></div>
        <label class="cl-f"><span>Your name</span><input name="name" required maxlength="80" autocomplete="name"></label>` : ""}
      <label class="cl-f"><span>Email</span><input name="email" type="email" required autocomplete="email"></label>
      ${reset ? "" : `<label class="cl-f"><span>Password</span><input name="password" type="password" required minlength="6" autocomplete="${up ? "new-password" : "current-password"}"></label>`}
      <div class="cl-actions"><span id="clMsg"></span><button class="btn accent" type="submit">${up ? "Create account" : reset ? "Send reset link" : "Sign in"}</button></div>
      <div class="cl-switch">${up ? 'Already have an account? <a href="#" data-auth="in">Sign in</a>'
        : reset ? '<a href="#" data-auth="in">Back to sign in</a>'
        : 'New here? <a href="#" data-auth="up">Create an account</a> · <a href="#" data-auth="reset">Forgot password?</a>'}</div>
    </form>`;
    const f = $(".cl-auth");
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      const d = Object.fromEntries(new FormData(f));
      busy = true; msg(up ? "Creating your account…" : reset ? "Sending…" : "Signing in…");
      let r;
      if (up) r = await sb.auth.signUp({ email: d.email, password: d.password, options: { data: { full_name: d.name.trim(), role: d.role }, emailRedirectTo: location.origin } });
      else if (reset) r = await sb.auth.resetPasswordForEmail(d.email, { redirectTo: location.origin });
      else r = await sb.auth.signInWithPassword({ email: d.email, password: d.password });
      busy = false;
      if (r.error) { msg(r.error.message, true); return; }
      if (reset) { msg("Check your email for a link to set a new password."); return; }
      if (up && !r.data.session) { ctx.authMode = "in"; renderAuth("in"); msg("Account created. Check your email to confirm it, then sign in."); return; }
      host.toast(up ? "Account created. Welcome!" : "Signed in");
      view = "home";
    });
    $(".cl-switch").addEventListener("click", (e) => { const a = e.target.closest("[data-auth]"); if (a) { e.preventDefault(); renderAuth(a.dataset.auth); } });
    const first = f.querySelector("input[name=name], input[name=email]");
    if (first) first.focus();
  }
  function renderRecover() {
    setHead("Choose a new password", "");
    $("#classBody").innerHTML = `<form class="cl-auth"><label class="cl-f"><span>New password</span><input name="password" type="password" required minlength="6" autocomplete="new-password"></label>
      <div class="cl-actions"><span id="clMsg"></span><button class="btn accent" type="submit">Save password</button></div></form>`;
    $(".cl-auth").addEventListener("submit", async (e) => {
      e.preventDefault();
      const r = await sb.auth.updateUser({ password: new FormData(e.target).get("password") });
      if (r.error) { msg(r.error.message, true); return; }
      host.toast("Password saved"); view = "home"; render();
    });
  }
  function footer() {
    return `<div class="cl-foot"><span>Signed in as <b>${esc(profile.full_name || profile.email)}</b> · ${isTeacher() ? "Teacher" : "Student"}</span><button class="cl-link" data-act="signout">Sign out</button></div>`;
  }

  // ------------------------------------------------------------------ teacher
  async function renderTeacherHome() {
    setHead("My classes", "Create a class, share its code with your students, then set tasks.");
    const { data: classes, error } = await sb.from("classes").select("id, name, join_code, created_at, class_members(count), assignments(count)").order("created_at");
    if (error) return fail(error);
    $("#classBody").innerHTML = `<div class="cl-row-form"><input id="clNewClass" placeholder="New class name, e.g. Year 10 CS" maxlength="80"><button class="btn accent" data-act="newclass">Create class</button></div>
      <div id="clMsg"></div>
      <div class="cl-list">${classes.length ? classes.map((c) => `<button class="cl-card" data-class="${c.id}">
        <div><div class="cl-name">${esc(c.name)}</div><div class="cl-meta">${(c.class_members[0] || {}).count || 0} students · ${(c.assignments[0] || {}).count || 0} tasks</div></div>
        <span class="cl-code" title="Join code">${esc(c.join_code)}</span></button>`).join("") : '<div class="cl-empty"><p>No classes yet. Create your first one above.</p></div>'}</div>${footer()}`;
    ctx.classes = classes;
  }
  async function renderClass() {
    const c = ctx.cls;
    setHead(c.name, "", "home");
    $("#classSub").innerHTML = `Students join with the code <b class="cl-code big">${esc(c.join_code)}</b> <button class="cl-link" data-act="copycode">Copy</button>`;
    const [m, a] = await Promise.all([
      sb.from("class_members").select("student_id, joined_at, profiles(full_name, email)").eq("class_id", c.id).order("joined_at"),
      sb.from("assignments").select("id, title, due_at, created_at, tests, mark_scheme, submissions(count)").eq("class_id", c.id).order("created_at", { ascending: false }),
    ]);
    if (m.error || a.error) return fail(m.error || a.error);
    ctx.members = m.data; ctx.assignments = a.data;
    const n = m.data.length;
    $("#classBody").innerHTML = `<div class="cl-split">
      <section><div class="cl-h">Tasks <button class="btn accent sm" data-act="newtask">New task</button></div>
        <div class="cl-list">${a.data.length ? a.data.map((x) => `<button class="cl-card" data-assign="${x.id}">
          <div><div class="cl-name">${esc(x.title)}</div><div class="cl-meta">${x.tests.length} tests${x.mark_scheme.length ? " · mark scheme" : ""}${x.due_at ? " · due " + esc(when(x.due_at)) : ""}</div></div>
          <span class="cl-pill">${(x.submissions[0] || {}).count || 0} / ${n} handed in</span></button>`).join("") : '<div class="cl-empty"><p>No tasks yet. Open a question and its tests in the editor, then press <b>New task</b>.</p></div>'}</div></section>
      <section><div class="cl-h">Students (${n})</div>
        <div class="cl-people">${n ? m.data.map((s) => `<div class="cl-person"><span class="acc-av s">${esc(initials(s.profiles && s.profiles.full_name))}</span><div><div>${esc((s.profiles && s.profiles.full_name) || "Student")}</div><small>${esc(s.profiles && s.profiles.email)}</small></div>
          <button class="cl-link danger" data-remove="${s.student_id}" title="Remove from class">Remove</button></div>`).join("") : `<div class="cl-empty"><p>No students yet. Give them the code <b>${esc(c.join_code)}</b>.</p></div>`}</div></section>
    </div><div class="cl-foot"><span></span><button class="cl-link danger" data-act="delclass">Delete this class</button></div>`;
  }
  function renderNew() {
    const c = ctx.cls, cur = host.currentTask();
    setHead("New task for " + c.name, "Students get the question, the starter code and the tests. With a mark scheme, the AI also marks their answer.", "class");
    const ms = (cur.markScheme || []).map((p) => `[${p.marks}] ${p.point}`).join("\n");
    $("#classBody").innerHTML = `<form class="cl-new">
      <label class="cl-f"><span>Title</span><input name="title" required maxlength="120" value="${esc(cur.title)}"></label>
      <label class="cl-f"><span>Question (Markdown)</span><textarea name="question" rows="7" maxlength="20000" placeholder="Write the question, or open it in a .md tab before pressing New task">${esc(cur.question)}</textarea></label>
      <label class="cl-f"><span>Starter code</span><textarea name="starter" rows="3" class="mono" maxlength="20000">${esc(cur.starter || "// Write your answer here\n")}</textarea></label>
      <div class="cl-f"><span>Tests</span><div class="cl-note">${cur.tests.length ? `The <b>${cur.tests.length} tests</b> in your Tests tab will be used (${cur.tests.map((t) => esc(t.name)).join(", ")}). Students get them in their Tests tab, and their results come back to you.` : "Your Tests tab is empty, so this task will have no tests. Add tests there first if you want answers checked automatically."}</div></div>
      <label class="cl-f"><span>Mark scheme (optional, one point per line, marks in brackets)</span><textarea name="ms" rows="4" maxlength="10000" placeholder="[1] Inputs the number of students&#10;[2] Uses a loop to total the marks">${esc(ms)}</textarea></label>
      <label class="cl-f half"><span>Due (optional)</span><input name="due" type="datetime-local"></label>
      <div class="cl-actions"><span id="clMsg"></span><button class="btn accent" type="submit">Set the task</button></div>
    </form>`;
    $(".cl-new").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      const d = Object.fromEntries(new FormData(e.target));
      const mark_scheme = String(d.ms || "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
        const m = /^\[?(\d+)\]?\s*[-:.)]?\s*(.+)$/.exec(l);
        return m ? { point: m[2], marks: +m[1] || 1 } : { point: l, marks: 1 };
      });
      busy = true; msg("Saving…");
      const { error } = await sb.from("assignments").insert({ class_id: c.id, title: d.title.trim(), question: d.question, starter: d.starter, tests: cur.tests, mark_scheme, due_at: d.due ? new Date(d.due).toISOString() : null });
      busy = false;
      if (error) { msg(error.message, true); return; }
      host.toast(`Task set for ${c.name}`);
      view = "class"; render();
    });
  }
  async function renderResults() {
    const a = ctx.assign, n = ctx.members.length;
    setHead(a.title, "", "class");
    const { data: subs, error } = await sb.from("submissions").select("student_id, code, passed, total, score, out_of, updated_at").eq("assignment_id", a.id);
    if (error) return fail(error);
    const by = new Map(subs.map((s) => [s.student_id, s]));
    const done = subs.length, avg = done ? Math.round(subs.reduce((t, s) => t + (s.total ? s.passed / s.total : 0), 0) / done * 100) : 0;
    const scored = subs.filter((s) => s.out_of), avgScore = scored.length ? Math.round(scored.reduce((t, s) => t + s.score / s.out_of, 0) / scored.length * 100) : null;
    $("#classSub").textContent = `${done} of ${n} handed in${done && a.tests.length ? ` · average ${avg}% of tests passed` : ""}${avgScore != null ? ` · average mark ${avgScore}%` : ""}${a.due_at ? ` · due ${when(a.due_at)}` : ""}`;
    ctx.subs = by;
    const cell = (s) => {
      if (!s) return '<span class="cl-st none">Not handed in</span>';
      const all = s.total && s.passed === s.total;
      return `<span class="cl-st ${all ? "ok" : s.passed ? "part" : "bad"}">${s.total ? `${s.passed}/${s.total} tests` : "Handed in"}</span>`;
    };
    $("#classBody").innerHTML = `<div class="cl-table-wrap"><table class="cl-table"><thead><tr><th>Student</th><th>Tests</th><th>Mark</th><th>Handed in</th><th></th></tr></thead><tbody>
      ${ctx.members.map((m) => { const s = by.get(m.student_id); return `<tr><td>${esc((m.profiles && m.profiles.full_name) || "Student")}</td><td>${cell(s)}</td><td>${s && s.out_of ? `${+s.score}/${+s.out_of}` : "–"}</td><td>${s ? esc(when(s.updated_at)) : "–"}</td>
        <td>${s ? `<button class="cl-link" data-code="${m.student_id}">Open code</button>` : ""}</td></tr>`; }).join("") || '<tr><td colspan="5" class="cl-empty">No students in this class yet.</td></tr>'}
    </tbody></table></div>
    <div class="cl-foot"><button class="cl-link" data-act="refresh">Refresh</button><button class="cl-link danger" data-act="delassign">Delete this task</button></div>`;
  }

  // ------------------------------------------------------------------ student
  async function renderStudentHome() {
    setHead("My classes", "Join a class with the code from your teacher. Your tasks appear here.");
    const { data: classes, error } = await sb.from("classes").select("id, name, profiles(full_name)").order("created_at");
    if (error) return fail(error);
    const ids = classes.map((c) => c.id);
    let asg = [], subs = [];
    if (ids.length) {
      const [a, s] = await Promise.all([
        sb.from("assignments").select("id, class_id, title, question, starter, tests, mark_scheme, due_at, created_at").in("class_id", ids).order("created_at", { ascending: false }),
        sb.from("submissions").select("assignment_id, passed, total, score, out_of, updated_at").eq("student_id", user.id),
      ]);
      if (a.error || s.error) return fail(a.error || s.error);
      asg = a.data; subs = s.data;
    }
    ctx.asg = new Map(asg.map((a) => [a.id, a]));
    const mine = new Map(subs.map((s) => [s.assignment_id, s]));
    $("#classBody").innerHTML = `<div class="cl-row-form"><input id="clJoin" placeholder="Class code, e.g. 4F7A2C" maxlength="12" autocapitalize="characters"><button class="btn accent" data-act="join">Join class</button></div>
      <div id="clMsg"></div>
      ${classes.length ? classes.map((c) => {
        const list = asg.filter((a) => a.class_id === c.id);
        return `<section class="cl-class"><div class="cl-h">${esc(c.name)}<small>${esc(c.profiles && c.profiles.full_name ? "with " + c.profiles.full_name : "")}</small><button class="cl-link danger" data-leave="${c.id}">Leave</button></div>
          <div class="cl-list">${list.length ? list.map((a) => { const s = mine.get(a.id); const late = a.due_at && !s && new Date(a.due_at) < new Date();
            return `<div class="cl-card static"><div><div class="cl-name">${esc(a.title)}</div><div class="cl-meta">${a.tests.length} tests${a.due_at ? ` · due ${esc(when(a.due_at))}` : ""}</div></div>
              <span class="cl-st ${s ? (s.total && s.passed === s.total ? "ok" : "part") : late ? "bad" : "none"}">${s ? `Handed in${s.total ? ` · ${s.passed}/${s.total} tests` : ""}${s.out_of ? ` · ${+s.score}/${+s.out_of}` : ""}` : late ? "Late" : "To do"}</span>
              <button class="btn sm" data-start="${a.id}">${s ? "Open again" : "Start"}</button></div>`; }).join("") : '<div class="cl-empty"><p>No tasks yet.</p></div>'}</div></section>`;
      }).join("") : '<div class="cl-empty"><p>You haven\'t joined a class yet. Ask your teacher for the class code.</p></div>'}${footer()}`;
  }
  function startTask(a) {
    const tabId = host.openTask({ title: a.title, question: a.question, starter: a.starter, tests: a.tests });
    store.set("classTask", { id: a.id, title: a.title, tabId, tests: a.tests, markScheme: a.mark_scheme, question: a.question });
    closeModal();
    renderTaskBar();
    host.toast("Task opened. Press Hand in when you're done.");
  }
  async function handIn() {
    const t = store.get("classTask", null);
    if (!t || busy) return;
    if (!user) { open(); return; }
    const code = host.tabCode(t.tabId);
    if (code == null) { host.toast("I can't find your answer tab for this task. Open it again from Classroom.", "err"); return; }
    if (!code.trim() || /^\s*(\/\/[^\n]*\s*)*$/.test(code)) { host.toast("Write your answer first", "err"); return; }
    busy = true;
    const btn = $("#taskHandIn");
    btn.disabled = true; btn.textContent = "Checking…";
    const results = await host.runTests(code, t.tests || []);
    const passed = results.filter((r) => r.pass).length;
    let score = null, outOf = null;
    if (t.markScheme && t.markScheme.length && host.aiOn()) {
      btn.textContent = "Marking…";
      const m = await host.markCode({ title: t.title, question: t.question, markScheme: t.markScheme, tests: t.tests || [] }, code);
      if (m && !m.error) { score = m.score; outOf = m.outOf; }
    }
    const { error } = await sb.from("submissions").upsert({ assignment_id: t.id, student_id: user.id, code, passed, total: results.length, results, score, out_of: outOf, updated_at: new Date().toISOString() }, { onConflict: "assignment_id,student_id" });
    busy = false;
    btn.disabled = false; btn.textContent = "Hand in";
    if (error) { host.toast("Couldn't hand in: " + error.message, "err"); return; }
    host.toast(`Handed in · ${passed}/${results.length} tests passed${outOf ? ` · ${score}/${outOf} marks` : ""}. You can hand in again to update it.`);
    host.handedIn({ passed, total: results.length });
  }
  function renderTaskBar() {
    const bar = $("#taskBar");
    if (!bar) return;
    const t = user && !isTeacher() ? store.get("classTask", null) : null;
    bar.hidden = !t;
    document.body.classList.toggle("in-task", !!t);
    if (t) $("#taskTitle").textContent = t.title;
  }

  // ------------------------------------------------------------------ actions
  async function fail(error) {
    $("#classBody").innerHTML = `<div class="cl-empty"><b>Something went wrong.</b><p>${esc(error.message || error)}</p><p>If this is a new setup, check that <code>supabase/schema.sql</code> has been run in the Supabase SQL editor.</p></div>${profile ? footer() : ""}`;
  }
  async function act(e) {
    const t = e.target.closest("button, a");
    if (!t || busy) return;
    const d = t.dataset;
    if (d.go) { view = d.go; render(); return; }
    if (d.class) { ctx.cls = ctx.classes.find((c) => c.id === d.class); view = "class"; render(); return; }
    if (d.assign) { ctx.assign = ctx.assignments.find((a) => a.id === d.assign); view = "assign"; render(); return; }
    if (d.start) { startTask(ctx.asg.get(d.start)); return; }
    if (d.code) {
      const s = ctx.subs.get(d.code), m = ctx.members.find((x) => x.student_id === d.code);
      const who = ((m && m.profiles && m.profiles.full_name) || "student").replace(/[^\w]+/g, "-").toLowerCase();
      host.openCode(`${who}-${host.slug(ctx.assign.title)}.pseudo`, s.code);
      closeModal();
      return;
    }
    if (d.remove) {
      if (!confirm("Remove this student from the class? Their handed-in work stays until you delete the task.")) return;
      const { error } = await sb.from("class_members").delete().eq("class_id", ctx.cls.id).eq("student_id", d.remove);
      if (error) host.toast(error.message, "err"); else render();
      return;
    }
    if (d.leave) {
      if (!confirm("Leave this class? You can join again with the code.")) return;
      const { error } = await sb.from("class_members").delete().eq("class_id", d.leave).eq("student_id", user.id);
      if (error) host.toast(error.message, "err"); else render();
      return;
    }
    switch (d.act) {
      case "signout":
        await sb.auth.signOut();
        store.set("classTask", null);
        host.toast("Signed out");
        view = "home"; ctx = {};
        render(); renderButton();
        break;
      case "newclass": {
        const name = $("#clNewClass").value.trim();
        if (!name) { $("#clNewClass").focus(); return; }
        busy = true;
        const { data, error } = await sb.from("classes").insert({ name, teacher_id: user.id }).select().single();
        busy = false;
        if (error) { msg(error.message, true); return; }
        ctx.cls = data; view = "class"; render();
        break;
      }
      case "copycode":
        try { await navigator.clipboard.writeText(ctx.cls.join_code); host.toast("Code copied"); } catch { host.toast(ctx.cls.join_code); }
        break;
      case "newtask": view = "new"; render(); break;
      case "refresh": render(); break;
      case "delclass":
        if (!confirm(`Delete "${ctx.cls.name}"? This removes its tasks and everything handed in. It can't be undone.`)) return;
        { const { error } = await sb.from("classes").delete().eq("id", ctx.cls.id); if (error) { host.toast(error.message, "err"); return; } }
        view = "home"; render();
        break;
      case "delassign":
        if (!confirm(`Delete the task "${ctx.assign.title}" and all the work handed in for it? This can't be undone.`)) return;
        { const { error } = await sb.from("assignments").delete().eq("id", ctx.assign.id); if (error) { host.toast(error.message, "err"); return; } }
        view = "class"; render();
        break;
      case "join": {
        const code = $("#clJoin").value.trim();
        if (!code) { $("#clJoin").focus(); return; }
        busy = true;
        const { data, error } = await sb.rpc("join_class", { p_code: code });
        busy = false;
        if (error) { msg(error.message, true); return; }
        host.toast(`Joined ${data.name}`);
        render();
        break;
      }
    }
  }

  function init(h) {
    host = h;
    document.body.insertAdjacentHTML("beforeend", `<div class="modal" id="classModal" hidden><div class="modal-card class-modal">
      <div class="modal-head"><div><div class="modal-title" id="classTitle">Classroom</div><div class="modal-sub" id="classSub"></div></div>
      <button class="btn icon" data-close title="Close (Esc)">${X}</button></div>
      <div class="class-body" id="classBody"></div></div></div>`);
    $("#classModal").addEventListener("click", (e) => {
      if (e.target === e.currentTarget || e.target.closest("[data-close]")) { closeModal(); return; }
      act(e);
    });
    $("#classModal").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && (e.target.id === "clNewClass" || e.target.id === "clJoin")) { e.preventDefault(); act({ target: e.target.nextElementSibling }); }
    });
    $("#btnAccount").addEventListener("click", () => open());
    $("#taskHandIn").addEventListener("click", handIn);
    $("#taskOpen").addEventListener("click", () => open());
    $("#taskClose").addEventListener("click", () => { store.set("classTask", null); renderTaskBar(); });
    renderButton();
    // Restore a session quietly (and finish email links) without loading Supabase for everyone.
    const hasSession = Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)) || /access_token|type=recovery|code=/.test(location.hash + location.search);
    if (hasSession) client().then(() => renderButton()).catch(() => {});
  }

  window.Classroom = { init, open, close: closeModal, isOpen: () => !$("#classModal").hidden };
})();
