// Accounts and classrooms, backed by Supabase.
// Teachers create classes, share a join code and set tasks (a question, starter code,
// tests and an optional mark scheme). Students join with the code, open a task, and
// submit: their code is run on the task's tests (and marked by the AI when there is a
// mark scheme), and the teacher sees every student's result.
(() => {
  let host = null, sb = null, cfg = undefined, user = null, profile = null, view = "home", ctx = {}, busy = false;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const store = {
    get: (k, d) => { try { const v = localStorage.getItem("pide." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set: (k, v) => { try { localStorage.setItem("pide." + k, JSON.stringify(v)); } catch { /* full */ } },
  };
  const when = (t) => t ? new Date(t).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "";
  const X = '<svg class="i" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>';
  const initials = (n) => (String(n || "?").trim().split(/\s+/).map((w) => w[0]).slice(0, 2).join("") || "?").toUpperCase();
  const isTeacher = () => profile && profile.role === "teacher";
  // Free plan (js/plan.js, migration 008). Both do nothing special while monetization is off.
  const aiHeaders = () => (window.Plan ? window.Plan.authHeaders({ "Content-Type": "application/json" }) : Promise.resolve({ "Content-Type": "application/json" }));
  /** Runs a Supabase insert; when a free plan limit stops it and the teacher watches an ad, runs it again. */
  async function withPlan(run) {
    let res = await run();
    for (let i = 0; i < 2 && res.error && window.Plan && (await window.Plan.handleDbError(res.error)); i++) res = await run();
    return res;
  }
  /** "NEW" label until the feature is opened once (js/app.js What's new). */
  const newPill = (k) => (window.PseudoNew && window.PseudoNew.isNew(k) ? ` <b class="new-pill">NEW</b>` : "");
  const seen = (k) => { if (window.PseudoNew) window.PseudoNew.seen(k); };

  // ------------------------------------------------------------------ setup
  // Local testing: http://localhost:<port>/?mock=supabase swaps Supabase for the in-memory
  // fake in tools/dev/supabase-mock.js. It never applies on the live site.
  const MOCK = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]mock=supabase(?:&|$)/.test(location.search);
  const loadMock = () => new Promise((ok, fail) => { const s = document.createElement("script"); s.src = "tools/dev/supabase-mock.js"; s.onload = ok; s.onerror = fail; document.head.appendChild(s); });
  async function config() {
    if (cfg !== undefined) return cfg;
    if (MOCK) { cfg = { url: "mock", anonKey: "mock" }; return cfg; }
    try { const r = await fetch("/api/config"); cfg = r.ok ? (await r.json()).supabase : null; } catch { cfg = null; }
    return cfg;
  }
  async function client() {
    if (sb) return sb;
    const c = await config();
    if (!c) return null;
    if (MOCK && !window.__sbMock) await loadMock();
    const { createClient } = MOCK ? { createClient: () => window.__sbMock } : await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    sb = createClient(c.url, c.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    sb.auth.onAuthStateChange(async (event, session) => {
      user = session ? session.user : null;
      if (event === "PASSWORD_RECOVERY") showGate("newpass");
      await loadProfile();
      renderButton();
      if (window.Plan) window.Plan.refresh();
      if (!$("#classModal").hidden) render();
    });
    const { data } = await sb.auth.getSession();
    user = data.session ? data.session.user : null;
    await loadProfile();
    return sb;
  }
  // Badges and progress are saved per account (table user_progress). load() returns the
  // saved data, null when there is none yet, or undefined when it can't be reached.
  const progressApi = {
    async load() {
      const { data, error } = await sb.from("user_progress").select("data").eq("user_id", user.id).maybeSingle();
      if (error) return undefined;
      return data ? data.data : null;
    },
    async save(d) {
      if (!user) return;
      await sb.from("user_progress").upsert({ user_id: user.id, data: d, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    },
  };
  let lastUid;
  function notifyUser() {
    const uid = user ? user.id : null;
    if (uid === lastUid) return;
    lastUid = uid;
    if (host.onUser) host.onUser(uid, progressApi);
  }
  async function loadProfile() {
    notifyUser();
    if (!user) { profile = null; return; }
    const { data } = await sb.from("profiles").select("*").eq("id", user.id).maybeSingle();
    profile = data || { id: user.id, email: user.email, full_name: (user.user_metadata || {}).full_name || "", role: (user.user_metadata || {}).role === "teacher" ? "teacher" : "student" };
  }

  /** CSV download, or a printable report (the browser's Print → Save as PDF). */
  function exportGrades(className, rows, pdf) {
    const head = ["Student", "Username", "Task", "Tests passed", "Tests", "Mark", "Out of", "Handed in"];
    const vals = rows.map((x) => [x.student, x.username || "", x.task, x.passed, x.total, x.score == null ? "" : +x.score, x.out_of == null ? "" : +x.out_of, x.handed_in ? new Date(x.handed_in).toISOString().slice(0, 16).replace("T", " ") : ""]);
    if (!pdf) {
      const cell = (v) => { const t = String(v == null ? "" : v); return /[",\n]/.test(t) || /^[=+\-@]/.test(t) ? `"${t.replace(/^([=+\-@])/, "'$1").replace(/"/g, '""')}"` : t; };
      const csv = [head, ...vals].map((r) => r.map(cell).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: `${host.slug ? host.slug(className) : "class"}-grades.csv` });
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
      return;
    }
    const w = window.open("", "_blank");
    if (!w) { host.toast("Allow pop-ups to open the report.", "err"); return; }
    w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(className)} grades</title><style>body{font:13px system-ui,sans-serif;margin:24px}table{border-collapse:collapse;width:100%}th,td{border:1px solid #bbb;padding:4px 6px;text-align:left}th{background:#eee}</style>
      <h2>${esc(className)}: grades</h2><p>PseudoIDE · Cambridge O Level 2210 / IGCSE 0478 · ${esc(new Date().toLocaleDateString())}</p>
      <table><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr>${vals.map((r) => `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join("")}</tr>`).join("") || '<tr><td colspan="8">No hand-ins yet.</td></tr>'}</table>
      <script>setTimeout(()=>print(),300)<\/script>`);
    w.document.close();
  }

  // ------------------------------------------------------------------ chrome
  function renderButton() {
    const b = $("#btnAccount");
    if (!b) return;
    if (profile) {
      b.innerHTML = avatarHtml(profile);
      b.title = `${profile.full_name || profile.email} · ${isTeacher() ? "Teacher" : "Student"} · Classroom`;
    } else {
      b.innerHTML = '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>';
      b.title = "Sign in · Classroom";
    }
    renderTaskBar();
  }
  /** The round picture from Edit profile (migration 006), or initials. */
  function avatarHtml(p, big) {
    const cls = `acc-av ${big ? "big " : ""}${p && p.role === "teacher" ? "t" : "s"}`;
    if (p && p.avatar_url && /^(https:\/\/|blob:)/.test(p.avatar_url)) return `<img class="${cls}" src="${esc(p.avatar_url)}" alt="">`;
    return `<span class="${cls}">${esc(initials((p && (p.full_name || p.email)) || "?"))}</span>`;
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
    if (!user) { closeModal(); showGate("login"); return; }
    render();
  }
  function setHead(title, sub, back) {
    $("#classTitle").innerHTML = (back ? `<button class="cl-back" data-go="${back}" title="Back"><svg viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>` : "") + esc(title);
    $("#classSub").textContent = sub || "";
  }
  const msg = (text, err) => { const m = $("#clMsg"); if (m) { m.textContent = text || ""; m.classList.toggle("err", !!err); } };

  async function render() {
    if (!user) { closeModal(); showGate("login"); return; }
    if (view === "recover") return renderRecover();
    if (view === "profile") return renderProfile();
    if (view === "person") return renderPerson();
    if (view === "exam" && isTeacher()) return renderExam();
    if (isTeacher()) {
      if (view === "class") return renderClass();
      if (view === "classedit") return renderClassSettings();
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
    return `<div class="cl-foot"><span>Signed in as <b>${esc(profile.full_name || profile.email)}</b>${profile.username ? ` (@${esc(profile.username)})` : ""} · ${isTeacher() ? "Teacher" : "Student"}</span><span class="cl-foot-links"><button class="cl-link" data-go="profile">Edit profile${newPill("editProfile")}</button><button class="cl-link" data-act="signout">Sign out</button></span></div>`;
  }

  // ------------------------------------------------------------------ edit profile
  // Same profile row as the phone app (mobile/src/app/profile.tsx). Pictures: avatars/<user id>/avatar.jpg, 256 px.
  const BIO_MAX = 200;
  function renderProfile() {
    seen("editProfile");
    setHead("Edit profile", "Changes show in the phone app too.", "home");
    const p = profile, first = p.first_name ?? (p.full_name || "").split(" ")[0], last = p.last_name ?? (p.full_name || "").split(" ").slice(1).join(" ");
    $("#classBody").innerHTML = `<form class="cl-auth cl-profile">
      <div class="cl-pic">${avatarHtml(p, true)}<div><label class="btn sm">${p.avatar_url ? "Change picture" : "Add a picture"}<input type="file" accept="image/png,image/jpeg,image/webp" hidden id="clPic"></label>
        ${p.avatar_url ? '<button type="button" class="cl-link danger" data-act="rmpic">Remove picture</button>' : ""}
        <small>Shown on your profile and to your classes. Anyone with its link can see it.</small></div></div>
      <div class="cl-two"><label class="cl-f"><span>First name</span><input name="first" required maxlength="40" value="${esc(first)}" autocomplete="given-name"></label>
      <label class="cl-f"><span>Last name</span><input name="last" maxlength="40" value="${esc(last)}" autocomplete="family-name"></label></div>
      <label class="cl-f"><span>Username</span><input name="username" required maxlength="20" pattern="[a-z0-9_.]{3,20}" value="${esc(p.username || "")}" autocapitalize="off" spellcheck="false"></label>
      <label class="cl-f"><span>Bio <em id="clBioN">${(p.bio || "").length}/${BIO_MAX}</em></span><textarea name="bio" rows="3" maxlength="${BIO_MAX}" placeholder="A line about you, like your school or favourite topic">${esc(p.bio || "")}</textarea></label>
      <div class="cl-actions"><span id="clMsg"></span><button class="btn accent" type="submit">Save</button></div>
    </form>${footer()}`;
    const f = $(".cl-profile");
    f.username.addEventListener("input", () => { f.username.value = f.username.value.toLowerCase().replace(/\s/g, ""); });
    f.bio.addEventListener("input", () => { $("#clBioN").textContent = `${f.bio.value.length}/${BIO_MAX}`; });
    $("#clPic").addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file || busy) return;
      busy = true; msg("Saving your picture…");
      try {
        const blob = await squareJpeg(file, 256);
        const path = `${user.id}/avatar.jpg`;
        const up = await sb.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", upsert: true });
        if (up.error) throw up.error;
        const url = `${sb.storage.from("avatars").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
        const { error } = await sb.from("profiles").update({ avatar_url: url }).eq("id", user.id);
        if (error) throw error;
        profile.avatar_url = url;
        busy = false; renderButton(); renderProfile(); host.toast("Picture saved");
      } catch (err) { busy = false; msg("Couldn't save your picture. " + (err.message || ""), true); }
    });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      const d = Object.fromEntries(new FormData(f));
      const fn = d.first.trim(), ln = d.last.trim(), un = d.username.trim().toLowerCase();
      if (!/^[a-z0-9_.]{3,20}$/.test(un)) { msg("Usernames are 3 to 20 letters, numbers, dots or underscores.", true); return; }
      busy = true; msg("Saving…");
      if (un !== (profile.username || "")) {
        const r = await sb.rpc("set_my_username", { p_username: un });
        if (r.error) { busy = false; msg(/taken|duplicate|unique/i.test(r.error.message) ? "That username is taken. Try another one." : r.error.message, true); return; }
        profile.username = r.data || un;
      }
      const row = { first_name: fn, last_name: ln, full_name: `${fn} ${ln}`.trim(), bio: d.bio.trim().slice(0, BIO_MAX) || null };
      const { error } = await sb.from("profiles").update(row).eq("id", user.id);
      busy = false;
      if (error) { msg(error.message, true); return; }
      Object.assign(profile, row);
      renderButton(); host.toast("Profile saved");
      view = "home"; render();
    });
  }
  /** Centre square of an image, resized to size×size, as a JPEG blob. */
  function squareJpeg(file, size) {
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const side = Math.min(img.naturalWidth, img.naturalHeight), cv = document.createElement("canvas");
        cv.width = cv.height = size;
        cv.getContext("2d").drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, size, size);
        URL.revokeObjectURL(url);
        cv.toBlob((b) => (b ? res(b) : rej(new Error("Couldn't read that picture."))), "image/jpeg", 0.85);
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Couldn't read that picture.")); };
      img.src = url;
    });
  }

  // ------------------------------------------------------------------ mark an exam (teachers)
  // api/buddy.js mode "exam". The phone app has the same screen (mobile/src/app/mark-exam.tsx).
  // Nothing is saved: the files go to the AI once and the result stays on screen to copy or print.
  const EXAM_PARTS = [
    ["questions", "Exam questions", "Type or paste the questions, or add photos or PDFs of the paper."],
    ["answers", "Student's answers", "Type the answers, or add photos of the student's answer sheets."],
    ["scheme", "Mark scheme (optional)", "Without one, the buddy writes its own Cambridge-style mark scheme, like it does for practice questions."],
  ];
  function renderExam() {
    seen("markExam");
    setHead("Mark an exam", "The buddy marks one student's exam. Check the marks before you use them.", "home");
    ctx.exam = ctx.exam || { questions: [], answers: [], scheme: [] };
    const files = (k) => ctx.exam[k].map((f, i) => `<span class="cl-file">${esc(f.name)} <button type="button" class="cl-link danger" data-rmfile="${k}:${i}" title="Remove">✕</button></span>`).join("");
    $("#classBody").innerHTML = `<form class="cl-new cl-exam">
      ${EXAM_PARTS.map(([k, label, hint]) => `<div class="cl-f"><span>${label}</span>
        <textarea name="${k}" rows="${k === "scheme" ? 3 : 5}" maxlength="30000" placeholder="${esc(hint)}">${esc((ctx.examText || {})[k] || "")}</textarea>
        <div class="cl-files">${files(k)}<label class="btn sm">Add photos or PDFs<input type="file" accept="image/*,application/pdf" multiple hidden data-files="${k}"></label></div></div>`).join("")}
      <div class="cl-actions"><span id="clMsg"></span><button class="btn accent" type="submit">Mark it</button></div>
    </form>${ctx.examResult ? examResultHtml(ctx.examResult) : ""}`;
    const f = $(".cl-exam");
    const keep = () => { ctx.examText = Object.fromEntries(EXAM_PARTS.map(([k]) => [k, f[k].value])); };
    f.addEventListener("input", keep);
    $$("[data-files]", f).forEach((inp) => inp.addEventListener("change", async () => {
      keep();
      try {
        for (const file of inp.files) {
          if (Object.values(ctx.exam).flat().length >= 10) throw new Error("Use at most 10 photos or PDFs in total.");
          ctx.exam[inp.dataset.files].push(await examFile(file));
        }
      } catch (err) { host.toast(err.message, "err"); }
      renderExam();
    }));
    f.addEventListener("click", (e) => {
      const b = e.target.closest("[data-rmfile]");
      if (!b) return;
      const [k, i] = b.dataset.rmfile.split(":");
      keep(); ctx.exam[k].splice(+i, 1); renderExam();
    });
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      keep();
      const sec = (k) => ({ text: ctx.examText[k] || "", files: ctx.exam[k].map(({ mime, data }) => ({ mime, data })) });
      if (!sec("questions").text.trim() && !ctx.exam.questions.length) { msg("Add the exam questions first.", true); return; }
      if (!sec("answers").text.trim() && !ctx.exam.answers.length) { msg("Add the student's answers first.", true); return; }
      busy = true; msg("Marking… a long exam can take a few minutes. Keep this window open.");
      $(".cl-exam [type=submit]").disabled = true;
      let r, j;
      try {
        const send = async () => fetch("/api/buddy", { method: "POST", headers: await aiHeaders(), body: JSON.stringify({ mode: "exam", questions: sec("questions"), answers: sec("answers"), scheme: sec("scheme") }) });
        r = await send();
        j = await r.json().catch(() => null);
        if ((r.status === 402 || r.status === 401) && window.Plan && (await window.Plan.handleApi(r, j))) { r = await send(); j = await r.json().catch(() => null); }
      } catch { r = null; }
      busy = false;
      if (!r) { msg("Can't reach the server. Check your internet connection.", true); $(".cl-exam [type=submit]").disabled = false; return; }
      if (!r.ok || !j || !j.result) {
        msg(r.status === 429 ? "Too many requests just now. Wait a few minutes and try again." : r.status === 503 ? "AI marking is switched off at the moment." : (j && j.error) || "Marking failed. Please try again.", true);
        $(".cl-exam [type=submit]").disabled = false; return;
      }
      ctx.examResult = j.result;
      renderExam();
      const out = $(".cl-exam-result"); if (out) out.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  function examReport(x) {
    const pct = x.outOf ? Math.round(x.score / x.outOf * 100) : 0;
    return [`${x.title}: ${x.score}/${x.outOf} (${pct}%)`, x.scheme === "given" ? "Marked with your mark scheme." : "No mark scheme was given, so the buddy wrote one.", "",
      ...x.questions.map((q) => `${q.number}: ${q.awarded}/${q.marks}${q.comment ? ` - ${q.comment}` : ""}`), "", x.summary,
      ...(x.improve.length ? ["", "To work on:", ...x.improve.map((i) => `- ${i}`)] : [])].join("\n");
  }
  function examResultHtml(x) {
    const pct = x.outOf ? Math.round(x.score / x.outOf * 100) : 0;
    return `<section class="cl-exam-result">
      <div class="cl-h">${esc(x.title)} <span class="cl-score">${x.score} / ${x.outOf} · ${pct}%</span></div>
      <div class="cl-note">${x.scheme === "given" ? "Marked with your mark scheme." : "No mark scheme was given, so the buddy wrote its own Cambridge-style one for each part (shown below)."}
        ${x.unclear.length ? `<br><b>Check these by hand:</b> ${x.unclear.map(esc).join(", ")} (hard to read or match).` : ""}</div>
      ${x.questions.map((q) => `<details class="cl-q"><summary><b>${esc(q.number)}</b><span>${esc(q.answer || "")}</span><span class="cl-st ${q.awarded === q.marks ? "ok" : q.awarded ? "part" : "bad"}">${q.awarded}/${q.marks}</span></summary>
        ${q.points.length ? `<ul>${q.points.map((p) => `<li class="${p.awarded ? "ok" : ""}">${p.awarded ? "✓" : "✗"} [${p.marks}] ${esc(p.point)}</li>`).join("")}</ul>` : ""}
        ${q.comment ? `<p>${esc(q.comment)}</p>` : ""}</details>`).join("")}
      ${x.summary ? `<p>${esc(x.summary)}</p>` : ""}
      ${x.improve.length ? `<div class="cl-h">To work on</div><ul>${x.improve.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : ""}
      <div class="cl-actions"><button class="btn sm" type="button" data-act="examcopy">Copy report</button><button class="btn sm" type="button" data-act="examprint">Print</button><button class="btn sm" type="button" data-act="examnew">Mark another</button></div>
    </section>`;
  }
  /** A photo (shrunk to 1600 px JPEG) or a PDF, as base64 for the AI. */
  function examFile(file) {
    if (file.type === "application/pdf") {
      if (file.size > 2_900_000) return Promise.reject(new Error(`${file.name} is over 3 MB. Use fewer pages or photos instead.`));
      return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res({ name: file.name, mime: file.type, data: String(r.result).split(",")[1] }); r.onerror = () => rej(new Error("Couldn't read " + file.name)); r.readAsDataURL(file); });
    }
    if (!file.type.startsWith("image/")) return Promise.reject(new Error("Use photos or PDFs."));
    return new Promise((res, rej) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), cv = document.createElement("canvas");
        cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
        cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        res({ name: file.name, mime: "image/jpeg", data: cv.toDataURL("image/jpeg", 0.75).split(",")[1] });
      };
      img.onerror = () => { URL.revokeObjectURL(url); rej(new Error("Couldn't read " + file.name)); };
      img.src = url;
    });
  }

  // ------------------------------------------------------------------ teacher
  async function renderTeacherHome() {
    setHead("My classes", "Create a class, share its code with your students, then set tasks.");
    // "*" rather than a column list, so this still loads before migration 007 adds description and archived.
    const { data: classes, error } = await sb.from("classes").select("*, class_members(count), assignments(count)").order("created_at");
    if (error) return fail(error);
    const card = (c) => `<button class="cl-card${c.archived ? " archived" : ""}" data-class="${c.id}">
        <div><div class="cl-name">${esc(c.name)}</div>${c.description ? `<div class="cl-desc">${esc(c.description)}</div>` : ""}<div class="cl-meta">${(c.class_members[0] || {}).count || 0} students · ${(c.assignments[0] || {}).count || 0} tasks</div></div>
        ${c.archived ? '<span class="cl-pill">Archived</span>' : `<span class="cl-code" title="Join code">${esc(c.join_code)}</span>`}</button>`;
    const active = classes.filter((c) => !c.archived), archived = classes.filter((c) => c.archived);
    $("#classBody").innerHTML = `<div class="cl-row-form"><input id="clNewClass" placeholder="New class name, e.g. Year 10 CS" maxlength="80"><button class="btn accent" data-act="newclass">Create class</button></div>
      <button class="cl-card cl-exam-card" data-go="exam"><div><div class="cl-name">📝 Mark an exam${newPill("markExam")}</div><div class="cl-meta">Add a school exam's questions and a student's answers (typed, photos or PDFs). The buddy marks it, with your mark scheme if you have one.</div></div><span class="cl-pill">AI</span></button>
      <div id="clMsg"></div>
      <div class="cl-list">${active.length ? active.map(card).join("") : `<div class="cl-empty"><p>${archived.length ? "No open classes. Create one above, or unarchive one below." : "No classes yet. Create your first one above."}</p></div>`}</div>
      ${archived.length ? `<details class="cl-archived"><summary>Archived classes (${archived.length})</summary><div class="cl-list">${archived.map(card).join("")}</div></details>` : ""}${footer()}`;
    ctx.classes = classes;
  }
  async function renderClass() {
    const c = ctx.cls;
    setHead(c.name, "", "home");
    $("#classSub").innerHTML = (c.archived ? "Archived: students don't see this class and no one can join."
      : `Students join with the code <b class="cl-code big">${esc(c.join_code)}</b> <button class="cl-link" data-act="copycode">Copy</button>`)
      + ` <button class="cl-link" data-go="classedit">⚙ Class settings</button>`;
    const [m, a] = await Promise.all([
      sb.from("class_members").select("student_id, joined_at, profiles!class_members_student_id_fkey(full_name, email)").eq("class_id", c.id).order("joined_at"),
      sb.from("assignments").select("id, title, due_at, created_at, tests, mark_scheme, submissions(count)").eq("class_id", c.id).order("created_at", { ascending: false }),
    ]);
    if (m.error || a.error) return fail(m.error || a.error);
    ctx.members = m.data; ctx.assignments = a.data;
    const n = m.data.length;
    $("#classBody").innerHTML = `${c.description ? `<p class="cl-desc big">${esc(c.description)}</p>` : ""}<div class="cl-split">
      <section><div class="cl-h">Tasks <button class="btn accent sm" data-act="newtask">New task</button></div>
        <div class="cl-list">${a.data.length ? a.data.map((x) => `<button class="cl-card" data-assign="${x.id}">
          <div><div class="cl-name">${esc(x.title)}</div><div class="cl-meta">${x.tests.length} tests${x.mark_scheme.length ? " · mark scheme" : ""}${x.due_at ? " · due " + esc(when(x.due_at)) : ""}</div></div>
          <span class="cl-pill">${(x.submissions[0] || {}).count || 0} / ${n} handed in</span></button>`).join("") : '<div class="cl-empty"><p>No tasks yet. Open a question and its tests in the editor, then press <b>New task</b>.</p></div>'}</div></section>
      <section><div class="cl-h">Students (${n})</div>
        <div class="cl-people">${n ? m.data.map((s) => `<div class="cl-person"><span class="acc-av s">${esc(initials(s.profiles && s.profiles.full_name))}</span><div><div><button class="cl-link cl-person-link" data-person="${s.student_id}">${esc((s.profiles && s.profiles.full_name) || "Student")}</button></div><small>${esc(s.profiles && s.profiles.email)}</small></div>
          <button class="cl-link danger" data-remove="${s.student_id}" title="Remove from class">Remove</button></div>`).join("") : `<div class="cl-empty"><p>No students yet. Give them the code <b>${esc(c.join_code)}</b>.</p></div>`}</div></section>
    </div><div class="cl-foot"><span></span><button class="cl-link" data-go="classedit">Class settings</button></div>`;
  }
  // Teacher: rename, describe, new join code, archive, delete (migration 007 adds description and archived).
  function renderClassSettings() {
    const c = ctx.cls;
    setHead("Class settings", c.name, "class");
    $("#classBody").innerHTML = `<form class="cl-new cl-settings">
      <label class="cl-f"><span>Class name</span><input name="name" required maxlength="80" value="${esc(c.name)}"></label>
      <label class="cl-f"><span>Description (optional, students see it)</span><textarea name="description" rows="2" maxlength="300" placeholder="e.g. Year 10, Paper 2 practice. Tasks every Monday.">${esc(c.description || "")}</textarea></label>
      <div class="cl-actions"><span id="clMsg"></span><button class="btn accent" type="submit">Save</button></div>
    </form>
    <section class="cl-set"><div class="cl-h">Join code</div>
      <p>Students join with <b class="cl-code big" id="clCode">${esc(c.join_code)}</b>. Shared it too widely? Make a new one. The old code stops working, and students already in the class stay in it.</p>
      <button class="btn" data-act="newcode">Make a new join code</button></section>
    <section class="cl-set"><div class="cl-h">${c.archived ? "Archived" : "Finished with this class?"}</div>
      <p>${c.archived ? "Students don't see this class and no one can join. Unarchive it to bring it back." : "Archive it to hide it from students and stop new students joining. Its tasks and handed-in work are kept, and you can unarchive it any time."}</p>
      <button class="btn" data-act="archive">${c.archived ? "Unarchive this class" : "Archive this class"}</button></section>
    <div class="cl-foot"><span></span><button class="cl-link danger" data-act="delclass">Delete this class</button></div>`;
    $(".cl-settings").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      const d = Object.fromEntries(new FormData(e.target));
      const patch = { name: String(d.name).trim(), description: String(d.description || "").trim() || null };
      if (!patch.name) return;
      busy = true; msg("Saving…");
      const { error } = await sb.from("classes").update(patch).eq("id", c.id);
      busy = false;
      if (error) { msg(error.message, true); return; }
      Object.assign(c, patch);
      host.toast("Class saved");
      view = "class"; render();
    });
  }
  // Topics for "Write it with AI" (same keys as api/buddy.js TOPICS and js/buddy.js PRACTICE_TOPICS).
  const AI_TOPICS = [
    ["mixed", "Mixed scenario (Paper 2 style)"], ["totalling", "Totalling and counting"], ["maxmin", "Max, min and average"],
    ["validation", "Validation"], ["arrays", "1D arrays"], ["arrays2d", "2D arrays"], ["strings", "String handling"],
    ["search", "Linear search"], ["sort", "Bubble sort"], ["selection", "IF and CASE"], ["loops", "Loops"],
    ["subroutines", "Procedures and functions"], ["files", "File handling"],
  ];
  // datetime-local wants local time without a zone: 2026-12-07T23:59
  const localInput = (iso) => { if (!iso) return ""; const d = new Date(iso); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };
  function renderNew() {
    const c = ctx.cls, ed = ctx.edit;
    const cur = ed ? { title: ed.title, question: ed.question, starter: ed.starter, tests: ed.tests, markScheme: ed.mark_scheme } : ctx.aiTask || host.currentTask();
    setHead(ed ? "Edit task" : "New task for " + c.name, ed ? "Students who start it from now on get the new version." : "Students get the question, the starter code and the tests. With a mark scheme, the AI also marks their answer.", ed ? "assign" : "class");
    const ms = (cur.markScheme || []).map((p) => `[${p.marks}] ${p.point}`).join("\n");
    $("#classBody").innerHTML = `${ed ? "" : `<div class="cl-ai">
        <div class="cl-ai-head"><b>✨ Write it with AI</b><span>The buddy writes an original Paper 2 style question with starter code, tests and a mark scheme. Check it before you set it.</span></div>
        <div class="cl-ai-row"><label class="cl-f"><span>Topic</span><select id="clAiTopic">${AI_TOPICS.map(([v, l]) => `<option value="${v}"${(ctx.aiOpts || {}).topic === v ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>
          <label class="cl-f"><span>Size</span><select id="clAiSize"><option value="short">Short (4–6 marks)</option><option value="long"${(ctx.aiOpts || {}).size === "long" ? " selected" : ""}>Long (15 marks)</option></select></label></div>
        <label class="cl-f"><span>Your idea (optional)</span><input id="clAiBrief" maxlength="500" value="${esc((ctx.aiOpts || {}).brief || "")}" placeholder="e.g. a school canteen that records daily sales"></label>
        <div class="cl-actions"><span id="clAiMsg"></span><button class="btn" type="button" id="clAiGo">${ctx.aiTask ? "Write another" : "Write the question"}</button></div>
      </div>`}
      <form class="cl-new">
      <label class="cl-f"><span>Title</span><input name="title" required maxlength="120" value="${esc(cur.title)}"></label>
      <label class="cl-f"><span>Question (Markdown)</span><textarea name="question" rows="7" maxlength="20000" placeholder="Write the question, or open it in a .md tab before pressing New task">${esc(cur.question)}</textarea></label>
      <label class="cl-f"><span>Starter code</span><textarea name="starter" rows="3" class="mono" maxlength="20000">${esc(cur.starter || "// Write your answer here\n")}</textarea></label>
      ${ctx.aiTask && ctx.aiTask.solution ? `<details class="cl-note"><summary>Model answer (only you see this)</summary><pre class="mono">${esc(ctx.aiTask.solution)}</pre></details>` : ""}
      <div class="cl-f"><span>Tests</span><div class="cl-note">${ed ? `The task keeps its <b>${cur.tests.length} tests</b>. To change the tests, set it again as a new task.` : ctx.aiTask ? `The buddy wrote <b>${cur.tests.length} tests</b> for this question (${cur.tests.map((t) => esc(t.name)).join(", ")})${ctx.aiTask.checked ? ", checked by running the model answer" : ". Some couldn't be checked against the model answer, so look at them before you set the task"}. Students get them in their Tests tab.` : cur.tests.length ? `The <b>${cur.tests.length} tests</b> in your Tests tab will be used (${cur.tests.map((t) => esc(t.name)).join(", ")}). Students get them in their Tests tab, and their results come back to you.` : "Your Tests tab is empty, so this task will have no tests. Add tests there first if you want answers checked automatically."}</div></div>
      <label class="cl-f"><span>Mark scheme (optional, one point per line, marks in brackets)</span><textarea name="ms" rows="4" maxlength="10000" placeholder="[1] Inputs the number of students&#10;[2] Uses a loop to total the marks">${esc(ms)}</textarea></label>
      <label class="cl-f half"><span>Due (optional)</span><input name="due" type="datetime-local" value="${ed ? localInput(ed.due_at) : ""}"></label>
      <div class="cl-actions"><span id="clMsg"></span><button class="btn accent" type="submit">${ed ? "Save changes" : "Set the task"}</button></div>
    </form>`;
    if ($("#clAiGo")) $("#clAiGo").addEventListener("click", async () => {
      if (busy) return;
      const opts = { topic: $("#clAiTopic").value, size: $("#clAiSize").value, brief: $("#clAiBrief").value.trim() };
      busy = true; ctx.aiOpts = opts;
      const btn = $("#clAiGo"), m = $("#clAiMsg");
      btn.disabled = true; m.textContent = "Writing the question… this can take up to a minute."; m.classList.remove("err");
      let r, j;
      try {
        // purpose: "class_task" = the teacher feature "AI-written tasks" (no free uses: an ad each, or Pro).
        const send = async () => fetch("/api/buddy", { method: "POST", headers: await aiHeaders(), body: JSON.stringify({ mode: "practice", purpose: "class_task", ...opts }) });
        r = await send();
        j = await r.json().catch(() => null);
        if ((r.status === 402 || r.status === 401) && window.Plan && (await window.Plan.handleApi(r, j))) { r = await send(); j = await r.json().catch(() => null); }
      } catch { r = null; }
      busy = false; btn.disabled = false;
      if (!r || !r.ok || !j || !j.task) {
        m.textContent = !r ? "Can't reach the server. Check your internet connection." : r.status === 429 ? "Too many requests just now. Wait a few minutes and try again." : r.status === 503 ? "AI is switched off at the moment." : (j && j.error) || "The AI couldn't write a question this time. Try again.";
        m.classList.add("err"); return;
      }
      const t = j.task;
      m.textContent = "Checking the tests against the model answer…";
      const made = host.expectedFrom ? await host.expectedFrom(t.solution || "", t.tests || []) : { tests: t.tests || [], checked: false };
      ctx.aiTask = { title: t.title, question: t.question, starter: t.starter || "// Write your answer here\n", tests: made.tests, checked: made.checked, markScheme: t.markScheme || [], solution: t.solution || "" };
      renderNew();
      host.toast("Question written. Check it, then press Set the task.");
    });
    $(".cl-new").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (busy) return;
      const d = Object.fromEntries(new FormData(e.target));
      const mark_scheme = String(d.ms || "").split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
        const m = /^\[?(\d+)\]?\s*[-:.)]?\s*(.+)$/.exec(l);
        return m ? { point: m[2], marks: +m[1] || 1 } : { point: l, marks: 1 };
      });
      busy = true; msg("Saving…");
      const due_at = d.due ? new Date(d.due).toISOString() : null;
      if (ed) {
        const patch = { title: d.title.trim(), question: d.question, starter: d.starter, mark_scheme, due_at };
        const { error } = await sb.from("assignments").update(patch).eq("id", ed.id);
        busy = false;
        if (error) { msg(error.message, true); return; }
        Object.assign(ed, patch);
        ctx.assign = ed; ctx.edit = null;
        host.toast("Task saved");
        view = "assign"; render();
        return;
      }
      const { error } = await withPlan(() => sb.from("assignments").insert({ class_id: c.id, title: d.title.trim(), question: d.question, starter: d.starter, tests: cur.tests, mark_scheme, due_at }));
      busy = false;
      if (error) { msg(error.message, true); return; }
      host.toast(`Task set for ${c.name}`);
      ctx.aiTask = null; ctx.aiOpts = null;
      view = "class"; render();
    });
  }
  async function renderResults() {
    const a = ctx.assign, n = ctx.members.length;
    setHead(a.title, "", "class");
    const [{ data: subs, error }, cl] = await Promise.all([
      sb.from("submissions").select("student_id, code, passed, total, score, out_of, updated_at").eq("assignment_id", a.id),
      sb.from("classes").select("*").order("created_at"),
    ]);
    if (error) return fail(error);
    // Other open classes this task can be copied to.
    const others = (cl.data || []).filter((x) => x.id !== ctx.cls.id && !x.archived);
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
      ${ctx.members.map((m) => { const s = by.get(m.student_id); return `<tr><td><button class="cl-link cl-person-link" data-person="${m.student_id}">${esc((m.profiles && m.profiles.full_name) || "Student")}</button></td><td>${cell(s)}</td><td>${s && s.out_of ? `${+s.score}/${+s.out_of}` : "–"}</td><td>${s ? esc(when(s.updated_at)) : "–"}</td>
        <td>${s ? `<button class="cl-link" data-code="${m.student_id}">Open code</button>` : ""}</td></tr>`; }).join("") || '<tr><td colspan="5" class="cl-empty">No students in this class yet.</td></tr>'}
    </tbody></table></div>
    <div class="cl-actions cl-task-tools"><button class="btn sm" data-act="edittask">✎ Edit task</button>
      <button class="btn sm" data-act="exportcsv" title="All of this class's marks as a spreadsheet">⬇ Export grades (CSV)</button><button class="btn sm" data-act="exportpdf" title="A printable report you can save as PDF">🖨 Grade report (PDF)</button>
      ${others.length ? `<span class="cl-copy"><select id="clCopyTo" aria-label="Class to copy to">${others.map((o) => `<option value="${o.id}">${esc(o.name)}</option>`).join("")}</select><button class="btn sm" data-act="copytask">Copy to this class</button></span>` : ""}</div>
    <div class="cl-foot"><button class="cl-link" data-act="refresh">Refresh</button><button class="cl-link danger" data-act="delassign">Delete this task</button></div>`;
  }

  // ------------------------------------------------------------------ student
  async function renderStudentHome() {
    setHead("My classes", "Join a class with the code from your teacher. Your tasks appear here.");
    const { data: all, error } = await sb.from("classes").select("*, profiles!classes_teacher_id_fkey(full_name)").order("created_at");
    if (error) return fail(error);
    const classes = all.filter((c) => !c.archived);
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
        return `<section class="cl-class"><div class="cl-h">${esc(c.name)}<small>${c.profiles && c.profiles.full_name ? `with <button class="cl-link cl-person-link" data-person="${c.teacher_id}">${esc(c.profiles.full_name)}</button>` : ""}</small><button class="cl-link danger" data-leave="${c.id}">Leave</button></div>
          ${c.description ? `<p class="cl-desc">${esc(c.description)}</p>` : ""}<details class="cl-mates" data-mates="${c.id}"><summary>Classmates</summary><div class="cl-mates-list"><div class="spinner"></div></div></details><div class="cl-list">${list.length ? list.map((a) => { const s = mine.get(a.id); const late = a.due_at && !s && new Date(a.due_at) < new Date();
            return `<div class="cl-card static"><div><div class="cl-name">${esc(a.title)}</div><div class="cl-meta">${a.tests.length} tests${a.due_at ? ` · due ${esc(when(a.due_at))}` : ""}</div></div>
              <span class="cl-st ${s ? (s.total && s.passed === s.total ? "ok" : "part") : late ? "bad" : "none"}">${s ? `Handed in${s.total ? ` · ${s.passed}/${s.total} tests` : ""}${s.out_of ? ` · ${+s.score}/${+s.out_of}` : ""}` : late ? "Late" : "To do"}</span>
              <button class="btn sm" data-start="${a.id}">${s ? "Open again" : "Start"}</button></div>`; }).join("") : '<div class="cl-empty"><p>No tasks yet.</p></div>'}</div></section>`;
      }).join("") : '<div class="cl-empty"><p>You haven\'t joined a class yet. Ask your teacher for the class code.</p></div>'}${footer()}`;
    // Classmates load when the list is opened (class_people(), migration 007): public fields only, never email.
    $$("details.cl-mates").forEach((d) => d.addEventListener("toggle", async () => {
      if (!d.open || d.dataset.loaded) return;
      d.dataset.loaded = "1";
      const box = d.querySelector(".cl-mates-list");
      const { data, error } = await sb.rpc("class_people", { p_class: d.dataset.mates });
      if (error) { box.innerHTML = `<p class="cl-desc">${esc(error.message)}</p>`; return; }
      const mates = (data || []).filter((x) => x.role !== "teacher" && x.id !== user.id);
      d.querySelector("summary").textContent = `Classmates (${mates.length})`;
      box.innerHTML = mates.length ? mates.map((x) => `<button class="cl-mate" data-person="${x.id}">${avatarHtml(x)}<span>${esc(x.full_name || x.username || "Student")}</span></button>`).join("")
        : '<p class="cl-desc">No one else has joined yet.</p>';
    }));
  }
  // Someone else's public profile: picture, name, username, bio, role and the classes you share (public_profile(),
  // migration 007). Only people you share a class with; never their email. Report goes to the owner (feedback table).
  async function renderPerson() {
    const back = ctx.personBack || "home";
    setHead("Profile", "", back);
    const { data: p, error } = await sb.rpc("public_profile", { p_user: ctx.person });
    if (error) return fail(error);
    if (!p) { $("#classBody").innerHTML = '<div class="cl-empty"><p>You can only see the profiles of people in your classes.</p></div>'; return; }
    const name = p.full_name || p.username || "Student", mine = p.id === user.id;
    setHead(name, p.role === "teacher" ? "Teacher" : "Student", back);
    $("#classBody").innerHTML = `<div class="cl-profile-view">
      ${avatarHtml(p, true)}
      <div class="cl-pv-name">${esc(name)}</div>${p.username ? `<div class="cl-meta">@${esc(p.username)}</div>` : ""}
      <section class="cl-set"><div class="cl-h">Bio</div><p>${p.bio ? esc(p.bio) : '<span class="cl-meta">No bio yet.</span>'}</p></section>
      ${(p.classes || []).length ? `<section class="cl-set"><div class="cl-h">${mine ? "Your classes" : "Classes you share"}</div><p>${p.classes.map(esc).join(" · ")}</p></section>` : ""}
      ${mine ? "" : `<div class="cl-report"><select id="clReportWhy" aria-label="Why are you reporting this profile?"><option>Inappropriate picture</option><option>Offensive bio or name</option><option>Something else</option></select><button class="cl-link danger" data-act="reportperson">⚑ Report this profile</button><span id="clMsg"></span></div>`}
    </div>`;
    ctx.personData = p;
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
    if (d.person) { if (view !== "person") ctx.personBack = view; ctx.person = d.person; view = "person"; render(); return; }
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
        view = "home"; ctx = {};
        closeModal(); renderButton();
        showGate("login");
        break;
      case "newclass": {
        const name = $("#clNewClass").value.trim();
        if (!name) { $("#clNewClass").focus(); return; }
        busy = true;
        const { data, error } = await withPlan(() => sb.from("classes").insert({ name, teacher_id: user.id }).select().single());
        busy = false;
        if (error) { msg(error.message, true); return; }
        ctx.cls = data; view = "class"; render();
        break;
      }
      case "copycode":
        try { await navigator.clipboard.writeText(ctx.cls.join_code); host.toast("Code copied"); } catch { host.toast(ctx.cls.join_code); }
        break;
      case "rmpic": {
        busy = true;
        await sb.storage.from("avatars").remove([`${user.id}/avatar.jpg`]);
        const { error } = await sb.from("profiles").update({ avatar_url: null }).eq("id", user.id);
        busy = false;
        if (error) { host.toast(error.message, "err"); return; }
        profile.avatar_url = null; renderButton(); render();
        break;
      }
      case "examcopy":
        try { await navigator.clipboard.writeText(examReport(ctx.examResult)); host.toast("Report copied"); } catch { host.toast("Couldn't copy. Select the text instead.", "err"); }
        break;
      case "examprint": {
        const w = window.open("", "_blank");
        if (!w) { host.toast("Allow pop-ups to print", "err"); return; }
        w.document.write(`<title>${esc(ctx.examResult.title)}</title><pre style="font:14px/1.5 system-ui;white-space:pre-wrap">${esc(examReport(ctx.examResult))}</pre>`);
        w.document.close(); w.print();
        break;
      }
      case "examnew": ctx.exam = null; ctx.examText = null; ctx.examResult = null; render(); break;
      case "newtask": ctx.aiTask = null; ctx.edit = null; view = "new"; render(); break;
      case "edittask": ctx.edit = ctx.assign; view = "new"; render(); break;
      case "reportperson": {
        const p = ctx.personData, why = $("#clReportWhy").value;
        busy = true;
        const { error } = await sb.from("feedback").insert({ user_id: user.id, platform: "web", app_version: "web",
          message: `[Report: profile] ${why}\n\n${p.role} ${p.id}: ${p.full_name || ""} @${p.username || ""}\n${p.bio || ""}\n${p.avatar_url || ""}`.slice(0, 4000) });
        busy = false;
        if (error) { msg("Couldn't send it. Please try again in a moment.", true); return; }
        t.closest(".cl-report").innerHTML = '<span class="cl-meta">Reported. Thank you, we will look at it.</span>';
        break;
      }
      case "exportcsv":
      case "exportpdf": {
        // Grade exports are Pro only while the free plan is on (class_results() checks it on the server).
        let res = await sb.rpc("class_results", { p_class: ctx.cls.id });
        if (res.error && window.Plan && (await window.Plan.handleDbError(res.error))) res = await sb.rpc("class_results", { p_class: ctx.cls.id });
        if (res.error) { if (!(window.Plan && window.Plan.limitOf(res.error))) host.toast(res.error.message, "err"); return; }
        exportGrades(ctx.cls.name, res.data || [], d.act === "exportpdf");
        break;
      }
      case "copytask": {
        const to = $("#clCopyTo").value, a = ctx.assign;
        busy = true;
        const { error } = await withPlan(() => sb.from("assignments").insert({ class_id: to, title: a.title, question: a.question, starter: a.starter, tests: a.tests, mark_scheme: a.mark_scheme, due_at: a.due_at }));
        busy = false;
        if (error) { host.toast(error.message, "err"); return; }
        host.toast(`Copied "${a.title}" to ${$("#clCopyTo").selectedOptions[0].textContent}`);
        break;
      }
      case "newcode": {
        if (!confirm("Make a new join code? The old code stops working. Students already in the class stay in it.")) return;
        busy = true;
        const { data, error } = await sb.rpc("new_join_code", { p_class: ctx.cls.id });
        busy = false;
        if (error) { host.toast(error.message, "err"); return; }
        ctx.cls.join_code = data; $("#clCode").textContent = data;
        host.toast("New join code: " + data);
        break;
      }
      case "archive": {
        const to = !ctx.cls.archived;
        if (to && !confirm(`Archive "${ctx.cls.name}"? Students stop seeing it and no one can join. Everything is kept, and you can unarchive it any time.`)) return;
        busy = true;
        const { error } = await sb.from("classes").update({ archived: to }).eq("id", ctx.cls.id);
        busy = false;
        if (error) { host.toast(error.message, "err"); return; }
        ctx.cls.archived = to;
        host.toast(to ? "Class archived" : "Class unarchived");
        view = "class"; render();
        break;
      }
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

  // ------------------------------------------------------------------ login page
  // Shown when someone opens the site without being signed in. "Skip" lets them in
  // without an account for this visit.
  const COUNTRIES = "Afghanistan|Albania|Algeria|Andorra|Angola|Argentina|Armenia|Australia|Austria|Azerbaijan|Bahamas|Bahrain|Bangladesh|Barbados|Belarus|Belgium|Belize|Benin|Bhutan|Bolivia|Bosnia and Herzegovina|Botswana|Brazil|Brunei|Bulgaria|Burkina Faso|Burundi|Cambodia|Cameroon|Canada|Chile|China|Colombia|Costa Rica|Croatia|Cyprus|Czechia|Denmark|Dominican Republic|Ecuador|Egypt|El Salvador|Estonia|Eswatini|Ethiopia|Fiji|Finland|France|Gabon|Gambia|Georgia|Germany|Ghana|Greece|Guatemala|Guyana|Honduras|Hong Kong|Hungary|Iceland|India|Indonesia|Iran|Iraq|Ireland|Israel|Italy|Jamaica|Japan|Jordan|Kazakhstan|Kenya|Kuwait|Kyrgyzstan|Laos|Latvia|Lebanon|Lesotho|Liberia|Libya|Lithuania|Luxembourg|Macau|Madagascar|Malawi|Malaysia|Maldives|Mali|Malta|Mauritius|Mexico|Moldova|Monaco|Mongolia|Montenegro|Morocco|Mozambique|Myanmar|Namibia|Nepal|Netherlands|New Zealand|Nicaragua|Niger|Nigeria|North Macedonia|Norway|Oman|Pakistan|Palestine|Panama|Papua New Guinea|Paraguay|Peru|Philippines|Poland|Portugal|Qatar|Romania|Russia|Rwanda|Saudi Arabia|Senegal|Serbia|Seychelles|Sierra Leone|Singapore|Slovakia|Slovenia|Somalia|South Africa|South Korea|Spain|Sri Lanka|Sudan|Suriname|Sweden|Switzerland|Syria|Taiwan|Tajikistan|Tanzania|Thailand|Togo|Trinidad and Tobago|Tunisia|Turkey|Turkmenistan|Uganda|Ukraine|United Arab Emirates|United Kingdom|United States|Uruguay|Uzbekistan|Venezuela|Vietnam|Yemen|Zambia|Zimbabwe|Other".split("|");
  const I = {
    user: '<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"/>',
    lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 15v2"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    card: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M6 16c.6-1.6 1.7-2.5 3-2.5s2.4.9 3 2.5M15 9h3M15 13h3"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6C3.8 8.4 2 12 2 12s3.6 7 10 7c1.8 0 3.4-.5 4.7-1.3"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    enter: '<path d="M10 17l5-5-5-5M15 12H3M14 4h5a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-5"/>',
    add: '<path d="M10 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 21a7 7 0 0 1 12.5-4.3M19 14v6M16 17h6"/>',
    back: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  };
  const ico = (n) => `<svg viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
  const field = (icon, name, label, type = "text", extra = "") => `<label class="g-field">${ico(icon)}
      <input name="${name}" type="${type}" placeholder=" " ${extra}><span class="g-label">${label}</span>
      ${type === "password" ? `<button type="button" class="g-eye" tabindex="-1" aria-label="Show password">${ico("eyeOff")}</button>` : ""}</label>`;
  let gateMode = "login";
  const gateMsg = (t, err) => { const m = $("#gateMsg"); m.textContent = t || ""; m.classList.toggle("err", !!err); };

  function showGate(mode) {
    gateMode = mode || "login";
    const g = $("#loginGate");
    g.hidden = false;
    document.body.classList.add("gated");
    gateThemeBtn();
    renderGate();
  }
  // Login page light/dark switch: just the two plain themes, not the full list.
  function gateThemeBtn() {
    const b = $("#gateTheme");
    if (!b || !host.themeIsLight) return;
    const light = host.themeIsLight();
    b.innerHTML = ico(light ? "moon" : "sun");
    b.title = light ? "Switch to dark" : "Switch to light";
    b.setAttribute("aria-label", b.title);
  }
  function hideGate() { $("#loginGate").hidden = true; document.body.classList.remove("gated"); }
  function renderGate() {
    const m = gateMode, box = $("#gateBox");
    const head = (t, sub) => `<div class="g-logo"><img src="assets/brand/icon-192.png" alt=""></div><h1 class="g-title">${t}</h1>${sub ? `<p class="g-sub">${sub}</p>` : ""}`;
    if (m === "login") {
      box.innerHTML = head("PseudoIDE", "Cambridge O Level 2210 and IGCSE 0478 pseudocode") + `<form class="g-form" novalidate>
        ${field("user", "login", "Email or username", "text", 'autocomplete="username" autocapitalize="off" required')}
        ${field("lock", "password", "Password", "password", 'autocomplete="current-password" required')}
        <div class="g-right"><a href="#" data-g="reset">Forgot password?</a></div>
        <div class="g-msg" id="gateMsg"></div>
        <button class="g-btn" type="submit">Sign in ${ico("enter")}</button>
        <div class="g-or"><span>or</span></div>
        <div class="g-alt"><a href="#" data-g="register">${ico("add")} I'm a new user</a><a href="#" class="g-skip" data-g="skip">${ico("arrow")} Skip</a></div>
      </form>`;
    } else if (m === "register") {
      box.innerHTML = head("Registration") + `<form class="g-form" novalidate>
        <div class="g-role"><label><input type="radio" name="role" value="student" checked><b>Student</b></label><label><input type="radio" name="role" value="teacher"><b>Teacher</b></label></div>
        <div class="g-two">${field("card", "first", "First name", "text", 'autocomplete="given-name" maxlength="40" required')}${field("card", "last", "Last name", "text", 'autocomplete="family-name" maxlength="40" required')}</div>
        ${field("user", "username", "Username", "text", 'autocomplete="username" autocapitalize="off" maxlength="20" required')}
        ${field("mail", "email", "Email", "email", 'autocomplete="email" required')}
        <label class="g-field">${ico("globe")}<select name="country" required><option value="" selected disabled hidden></option>${COUNTRIES.map((c) => `<option>${esc(c)}</option>`).join("")}</select><span class="g-label">Select your country</span></label>
        ${field("lock", "password", "Password", "password", 'autocomplete="new-password" minlength="6" required')}
        ${field("lock", "confirm", "Confirm password", "password", 'autocomplete="new-password" minlength="6" required')}
        <div class="g-msg" id="gateMsg"></div>
        <button class="g-btn" type="submit">Create account ${ico("arrow")}</button>
        <div class="g-alt one"><a href="#" data-g="login">${ico("back")} Already have an account?</a></div>
      </form>`;
    } else if (m === "reset") {
      box.innerHTML = head("Reset your password", "Enter your email and we'll send you a link to choose a new password.") + `<form class="g-form" novalidate>
        ${field("mail", "email", "Email", "email", 'autocomplete="email" required')}
        <div class="g-msg" id="gateMsg"></div>
        <button class="g-btn" type="submit">Send the link ${ico("arrow")}</button>
        <div class="g-alt one"><a href="#" data-g="login">${ico("back")} Back to sign in</a></div>
      </form>`;
    } else if (m === "newpass") {
      box.innerHTML = head("Choose a new password") + `<form class="g-form" novalidate>
        ${field("lock", "password", "New password", "password", 'autocomplete="new-password" minlength="6" required')}
        ${field("lock", "confirm", "Confirm password", "password", 'autocomplete="new-password" minlength="6" required')}
        <div class="g-msg" id="gateMsg"></div>
        <button class="g-btn" type="submit">Save password ${ico("arrow")}</button>
      </form>`;
    } else if (m === "check") {
      box.innerHTML = head("Check your email", `We sent a link to <b>${esc(ctx.gateEmail || "your email")}</b>. Open it to confirm your account, then sign in here.`) +
        `<div class="g-form"><button class="g-btn" data-g="login" type="button">Go to sign in ${ico("enter")}</button>
        <div class="g-alt one"><a href="#" class="g-skip" data-g="skip">${ico("arrow")} Skip for now</a></div></div>`;
    }
    const f = box.querySelector("form.g-form");
    if (f) {
      f.addEventListener("submit", (e) => { e.preventDefault(); gateSubmit(f); });
      const first = f.querySelector("input");
      if (first && !matchMedia("(max-width: 860px)").matches) first.focus();
    }
  }
  async function gateSubmit(f) {
    if (busy) return;
    const d = Object.fromEntries(new FormData(f));
    const btn = f.querySelector(".g-btn");
    const need = [...f.querySelectorAll("[required]")].find((x) => !String(x.value || "").trim());
    if (need) { gateMsg("Please fill in every field.", true); need.focus(); return; }
    const c = await client().catch(() => null);
    if (!c) { gateMsg("Sign-in isn't available right now. Press Skip to use the IDE without an account.", true); return; }
    busy = true; btn.disabled = true;
    try {
      if (gateMode === "login") {
        gateMsg("Signing in…");
        let email = d.login.trim();
        if (!email.includes("@")) {
          const r = await sb.rpc("email_for_login", { p_login: email, p_password: d.password });
          if (r.error || !r.data) { gateMsg(r.error ? "Sign in with your email for now." : "Wrong username or password.", true); return; }
          email = r.data;
        }
        const r = await sb.auth.signInWithPassword({ email, password: d.password });
        if (r.error) { gateMsg(/confirm/i.test(r.error.message) ? "Please confirm your email first: open the link we sent you." : /invalid/i.test(r.error.message) ? "That email/username or password is wrong." : r.error.message, true); return; }
        welcome();
      } else if (gateMode === "register") {
        const username = d.username.trim().toLowerCase();
        if (!/^[a-z0-9_.]{3,20}$/.test(username)) { gateMsg("Usernames are 3 to 20 letters, numbers, dots or underscores.", true); return; }
        if (d.password.length < 6) { gateMsg("Use a password of at least 6 characters.", true); return; }
        if (d.password !== d.confirm) { gateMsg("The two passwords don't match.", true); return; }
        gateMsg("Creating your account…");
        const free = await sb.rpc("username_available", { p_username: username });
        if (!free.error && free.data === false) { gateMsg("That username is taken. Try another one.", true); return; }
        const first = d.first.trim(), last = d.last.trim();
        const r = await sb.auth.signUp({ email: d.email.trim(), password: d.password, options: {
          emailRedirectTo: location.origin,
          data: { first_name: first, last_name: last, full_name: `${first} ${last}`.trim(), username, country: d.country, role: d.role },
        } });
        if (r.error) { gateMsg(r.error.message, true); return; }
        if (!r.data.session) { ctx.gateEmail = d.email.trim(); gateMode = "check"; renderGate(); return; }
        welcome(true);
      } else if (gateMode === "reset") {
        gateMsg("Sending…");
        const r = await sb.auth.resetPasswordForEmail(d.email.trim(), { redirectTo: location.origin });
        if (r.error) { gateMsg(r.error.message, true); return; }
        gateMsg("If there's an account with that email, a link is on its way.");
      } else if (gateMode === "newpass") {
        if (d.password !== d.confirm) { gateMsg("The two passwords don't match.", true); return; }
        const r = await sb.auth.updateUser({ password: d.password });
        if (r.error) { gateMsg(r.error.message, true); return; }
        host.toast("Password saved");
        hideGate();
      }
    } finally { busy = false; btn.disabled = false; }
  }
  async function welcome(isNew) {
    hideGate();
    await loadProfile();
    renderButton();
    const n = profile && (profile.first_name || profile.full_name || "").split(" ")[0];
    host.toast(isNew ? `Welcome to PseudoIDE${n ? ", " + n : ""}!` : `Welcome back${n ? ", " + n : ""}`);
  }
  function initGate() {
    document.body.insertAdjacentHTML("beforeend", `<div class="gate" id="loginGate" hidden><button type="button" class="g-theme" id="gateTheme"></button><div class="gate-box" id="gateBox"></div></div>`);
    gateThemeBtn();
    $("#loginGate").addEventListener("click", (e) => {
      if (e.target.closest("#gateTheme")) { host.setTheme(host.themeIsLight() ? "midnight" : "daylight"); gateThemeBtn(); return; }
      const eye = e.target.closest(".g-eye");
      if (eye) {
        const inp = eye.parentElement.querySelector("input");
        const show = inp.type === "password";
        inp.type = show ? "text" : "password";
        eye.innerHTML = ico(show ? "eye" : "eyeOff");
        eye.setAttribute("aria-label", show ? "Hide password" : "Show password");
        return;
      }
      const a = e.target.closest("[data-g]");
      if (!a) return;
      e.preventDefault();
      if (a.dataset.g === "skip") { try { sessionStorage.setItem("pide.skipLogin", "1"); } catch { /* private mode */ } hideGate(); return; }
      gateMode = a.dataset.g;
      renderGate();
    });
  }

  function init(h) {
    host = h;
    initGate();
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
    // Visitors who aren't signed in see the login page first (unless they skipped it this visit).
    const hasSession = Object.keys(localStorage).some((k) => /^sb-.*-auth-token$/.test(k)) || /access_token|type=recovery|code=/.test(location.hash + location.search);
    let skipped = false;
    try { skipped = sessionStorage.getItem("pide.skipLogin") === "1"; } catch { /* private mode */ }
    config().then((c) => {
      if (!c) return;
      if (!hasSession && !skipped) showGate("login");
      // The Supabase library is about 250 KB, so guests never download it. Signed-in users
      // load it now; on the login page it starts loading as soon as someone touches the form.
      const go = () => client().then(() => { renderButton(); if (user && !$("#loginGate").hidden && gateMode === "login") hideGate(); }).catch(() => {});
      if (hasSession) go();
      else $("#loginGate").addEventListener("focusin", go, { once: true });
    });
  }

  // client/user/profile are read by js/plan.js (free plan, Pro) to check the plan with the user's own token.
  window.Classroom = { init, open, close: closeModal, isOpen: () => !$("#classModal").hidden, client: () => client(), user: () => user, profile: () => profile, signIn: () => showGate("login") };
})();
