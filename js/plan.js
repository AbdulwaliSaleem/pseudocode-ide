// Free plan, rewarded ads and PseudoIDE Pro on the website (version 1.1). Sets window.Plan.
//
// Everything here is OFF unless /api/config says monetization.enabled AND the database switch is on
// (my_plan().enabled, migration 008). While it is off, every check says yes and nothing is shown.
// The real limits are enforced on the server (api/buddy.js and Supabase triggers); this file only
// shows remaining counts, the "watch an ad or get Pro" sheet and the Pro screen.
//
// Web ads use a pluggable provider (cfg.webAds): "none" (default: the sheet offers Pro only) or "mock"
// (local testing with `node tools/serve.js 5791 --mock-pay`). Ads are never shown during an exam.
// Pro on the web is bought with Paddle Billing (Paddle.js), with prices shown in the visitor's currency.
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const X = '<svg class="i" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>';

  // Themes everyone always has (accessibility: High Contrast). Rare themes earned with badges stay earned.
  const FREE_THEMES = ["system", "midnight", "daylight", "contrast"];
  // Features an ad can unlock one more of. The others are Pro only.
  const AD_FEATURES = ["ai_help", "ai_task", "exam", "mark_exam", "class_create", "task_create"];
  const NAMES = {
    ai_help: "AI help", ai_task: "AI-written tasks", exam: "practice exam", mark_exam: "exam marking",
    class_create: "classes", task_create: "tasks for this class today", export: "grade exports",
    programs: "saved programs", class_students: "class places",
  };
  const DAILY = ["ai_help", "ai_task", "exam", "mark_exam"];

  let cfg = null, cfgP = null, state = null, host = {};
  const listeners = [];

  async function conf() {
    if (cfg) return cfg;
    if (!cfgP) cfgP = fetch("/api/config").then((r) => (r.ok ? r.json() : {})).then((j) => (cfg = (j && j.monetization) || { enabled: false })).catch(() => (cfg = { enabled: false }));
    return cfgP;
  }
  const C = () => window.Classroom;
  const user = () => (C() && C().user ? C().user() : null);
  async function sb() { try { return C() && C().client ? await C().client() : null; } catch { return null; } }

  /** Headers for /api/buddy: the Supabase access token when signed in. */
  async function authHeaders(h = {}) {
    if (!user()) return h;
    const c = await sb();
    if (!c) return h;
    const { data } = await c.auth.getSession();
    const t = data && data.session && data.session.access_token;
    return t ? { ...h, Authorization: `Bearer ${t}` } : h;
  }

  async function refresh() {
    const c = await conf();
    if (!c.enabled) { state = null; emit(); return null; }
    const s = user() ? await sb() : null;
    if (!s) { state = { enabled: true, guest: true, pro: false }; emit(); return state; }
    const { data, error } = await s.rpc("my_plan");
    state = error ? null : data;
    emit();
    return state;
  }
  function emit() { listeners.forEach((f) => { try { f(state); } catch { /* ignore */ } }); renderBadge(); }
  const onChange = (f) => listeners.push(f);

  const on = () => !!(cfg && cfg.enabled && state && state.enabled);
  const isPro = () => !on() || !!state.pro;
  const limit = (f) => (state && state.limits && Number(state.limits[f])) || 0;
  const used = (f) => (state && state.used && Number(state.used[f])) || 0;
  const credits = (f) => (state && state.credits && Number(state.credits[f])) || 0;
  /** Free uses left today (null when there is no limit). */
  const remaining = (f) => (isPro() ? null : Math.max(0, limit(f) - used(f)));
  const examRunning = () => !!(host.examActive && host.examActive());

  function themeAllowed(id) {
    if (isPro() || FREE_THEMES.includes(id)) return true;
    const t = (window.PSEUDO_THEMES || []).find((x) => x.id === id);
    if (t && t.rare) return true; // earned with badges
    return ((state && state.unlocks) || []).some((u) => u.kind === "theme" && u.item === id && Date.parse(u.expires_at) > Date.now());
  }
  function themeUnlockLeft(id) {
    const u = ((state && state.unlocks) || []).find((x) => x.kind === "theme" && x.item === id);
    if (!u) return "";
    const h = Math.max(0, Math.round((Date.parse(u.expires_at) - Date.now()) / 3600000));
    return h ? `${h}h left` : "less than 1h left";
  }

  // ------------------------------------------------------------------ ads
  const adsAvailable = () => !!(cfg && cfg.webAds && cfg.webAds !== "none") && !!user() && !examRunning();
  const PROVIDERS = {
    // Local testing only: a 5-second pretend ad, then the dev server grants the credit like AdMob SSV would.
    mock: (feature) => new Promise((resolve) => {
      const m = document.createElement("div");
      m.className = "modal plan-ad"; m.id = "planAd";
      m.innerHTML = `<div class="modal-card plan-ad-card" role="dialog" aria-modal="true" aria-label="Advert"><div class="plan-ad-box">Test ad</div><p>Your reward is ready in <b>5</b> seconds…</p><button class="btn" data-skip>Close (no reward)</button></div>`;
      document.body.appendChild(m);
      let n = 5, done = false;
      const end = (ok) => { if (done) return; done = true; clearInterval(t); m.remove(); resolve(ok); };
      const t = setInterval(async () => {
        n -= 1; const b = m.querySelector("b"); if (b) b.textContent = n;
        if (n <= 0) {
          const r = await fetch("/api/dev-billing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "grant", uid: user().id, feature, txn: "web-mock-" + Date.now() }) }).catch(() => null);
          end(!!(r && r.ok));
        }
      }, 1000);
      m.querySelector("[data-skip]").addEventListener("click", () => end(false));
    }),
  };
  /** Shows one rewarded ad for `feature`; true once the server has granted the reward. */
  async function watchAd(feature) {
    if (!adsAvailable()) return false;
    const run = PROVIDERS[cfg.webAds];
    if (!run) return false;
    const before = feature.includes(":") ? -1 : credits(feature);
    if (!(await run(feature))) return false;
    // The credit is granted by the server (AdMob SSV / dev billing). Wait for it to show up.
    for (let i = 0; i < 10; i++) {
      await refresh();
      if (feature.includes(":") ? themeAllowed(feature.split(":")[1]) : credits(feature) > before) return true;
      await new Promise((r) => setTimeout(r, 1000));
    }
    return false;
  }

  // ------------------------------------------------------------------ the limit sheet
  /**
   * "You've used today's free X. Watch a short ad for 1 more, or get Pro."
   * Resolves "ad" (an ad was watched and the credit is there: try again), "pro" (the Pro screen opened) or null.
   */
  function limitSheet(feature, message, adFeature = feature) {
    return new Promise((resolve) => {
      const old = $("#planSheet"); if (old) old.remove();
      const canAd = (AD_FEATURES.includes(adFeature) || /^(theme|skin):/.test(adFeature)) && adsAvailable();
      const name = NAMES[feature] || "this";
      // Server messages for ad features already say "watch an ad or get Pro"; use them only when an ad can be shown.
      const useMsg = message && (canAd || !AD_FEATURES.includes(feature));
      const text = useMsg ? message : (DAILY.includes(feature)
        ? `You've used today's free ${name}.`
        : feature === "export" ? "Exporting grades is part of PseudoIDE Pro."
          : feature === "class_create" ? `The free plan has ${limit("classes")} class.`
            : feature === "task_create" ? `The free plan sets ${limit("task_create")} task a day for each class.`
              : `You've reached the free plan's limit for ${name}.`);
      const m = document.createElement("div");
      m.className = "modal"; m.id = "planSheet";
      m.innerHTML = `<div class="modal-card plan-sheet" role="dialog" aria-modal="true" aria-labelledby="planSheetT">
        <div class="modal-head"><div><div class="modal-title" id="planSheetT">${feature === "theme" ? "Pro theme" : canAd ? "Want one more?" : "Free plan limit"}</div></div><button class="btn icon" data-close title="Close (Esc)">${X}</button></div>
        <div class="plan-sheet-body"><p>${esc(text)}${feature === "theme" || useMsg ? "" : canAd ? " Watch a short ad for 1 more, or get Pro." : " Get Pro for no limits and no ads."}</p>
        ${DAILY.includes(feature) ? `<p class="plan-muted">Free uses come back every day at midnight UTC.</p>` : ""}
        <p class="plan-msg" aria-live="polite"></p></div>
        <div class="many-foot">${canAd ? `<button class="btn" data-ad>▶ Watch an ad</button>` : ""}<button class="btn accent" data-pro>Get Pro</button><button class="btn" data-close>Not now</button></div></div>`;
      document.body.appendChild(m);
      let done = false;
      const end = (v) => { if (done) return; done = true; m.remove(); document.removeEventListener("keydown", esc_); resolve(v); };
      const esc_ = (e) => { if (e.key === "Escape") end(null); };
      document.addEventListener("keydown", esc_);
      m.addEventListener("click", async (e) => {
        if (e.target === m || e.target.closest("[data-close]")) return end(null);
        if (e.target.closest("[data-pro]")) { end("pro"); openPro(); return; }
        const b = e.target.closest("[data-ad]");
        if (b) {
          b.disabled = true; m.hidden = true;
          const ok = await watchAd(adFeature);
          m.hidden = false; b.disabled = false;
          if (ok) { if (host.toast) host.toast(adFeature.includes(":") ? "Thanks for watching! It's yours for 24 hours." : "Thanks for watching! You've got 1 more."); end("ad"); }
          else m.querySelector(".plan-msg").textContent = "The ad didn't finish, so there's no reward this time.";
        }
      });
      const first = m.querySelector("[data-ad]") || m.querySelector("[data-pro]");
      if (first) first.focus();
    });
  }

  /**
   * Call with a fetch Response and its JSON from /api/buddy. Returns true when the caller should send the request
   * again (an ad was watched), false otherwise (the sheet or a sign-in message was shown).
   */
  async function handleApi(r, j) {
    if (!r) return false;
    if (r.status === 401 && j && j.signIn) {
      if (host.toast) host.toast(j.error || "Sign in to use the AI.", "err", { label: "Sign in", fn: () => C() && C().signIn() });
      return false;
    }
    if (r.status === 402 && j && j.limit) { await refresh(); return (await limitSheet(j.limit.feature)) === "ad"; }
    return false;
  }
  /** Reads a Supabase error from a trigger (DETAIL plan_limit:<feature>). Returns the feature or null. */
  const limitOf = (err) => { const m = /^plan_limit:([a-z_]+)$/.exec(String((err && err.details) || "")); return m ? m[1] : null; };
  /** For Supabase inserts: true when the caller should try the insert again (an ad was watched). */
  async function handleDbError(err) {
    const f = limitOf(err);
    if (!f) return false;
    await refresh();
    return (await limitSheet(f, err.message)) === "ad";
  }
  /** Before a client-only limit (programs on the web): true when allowed. */
  async function allowPrograms(count) {
    await conf();
    if (!on() || isPro() || count < limit("programs")) return true;
    await limitSheet("programs", `The free plan keeps ${limit("programs")} programs open. Close one, or get Pro for unlimited programs.`);
    return false;
  }

  // ------------------------------------------------------------------ Pro screen (Paddle)
  let paddleP = null;
  function loadPaddle() {
    const p = cfg && cfg.paddle;
    if (!p || !p.token) return Promise.resolve(null);
    if (paddleP) return paddleP;
    paddleP = new Promise((resolve) => {
      const s = document.createElement("script");
      s.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
      s.onload = () => {
        try {
          if (p.environment !== "production") window.Paddle.Environment.set("sandbox");
          window.Paddle.Initialize({ token: p.token, eventCallback: (ev) => { if (ev && ev.name === "checkout.completed") waitForPro(); } });
          resolve(window.Paddle);
        } catch { resolve(null); }
      };
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
    return paddleP;
  }
  /** Local prices from Paddle (PricePreview uses the visitor's location). */
  async function localPrices() {
    const p = cfg && cfg.paddle;
    if (cfg && cfg.mock) return { monthly: "PKR 560.00 (test)", yearly: "PKR 4,200.00 (test)" };
    const P = await loadPaddle();
    if (!P || !p.monthly || !p.yearly) return null;
    try {
      const r = await P.PricePreview({ items: [{ priceId: p.monthly, quantity: 1 }, { priceId: p.yearly, quantity: 1 }] });
      const li = r.data.details.lineItems;
      const find = (id) => { const x = li.find((l) => l.price.id === id); return x ? x.formattedTotals.total : ""; };
      return { monthly: find(p.monthly), yearly: find(p.yearly) };
    } catch { return null; }
  }
  async function waitForPro() {
    for (let i = 0; i < 20; i++) { await refresh(); if (state && state.pro) { if (host.toast) host.toast("🎉 You've got PseudoIDE Pro. Thank you!"); renderPro(); return; } await new Promise((r) => setTimeout(r, 1500)); }
    if (host.toast) host.toast("Payment received. Pro can take a minute to switch on: reload the page soon.");
  }
  async function checkout(which) {
    const u = user();
    if (!u) { closePro(); if (host.toast) host.toast("Sign in first, so Pro is saved to your account.", "err"); if (C()) C().signIn(); return; }
    if (cfg && cfg.mock) {
      await fetch("/api/dev-billing", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "setPro", uid: u.id, on: true }) });
      return waitForPro();
    }
    const P = await loadPaddle(), p = cfg && cfg.paddle;
    if (!P || !p || !p[which]) { if (host.toast) host.toast("Buying Pro on the website isn't ready yet. Please try again later.", "err"); return; }
    const email = (C() && C().profile && C().profile() && C().profile().email) || u.email;
    P.Checkout.open({ items: [{ priceId: p[which], quantity: 1 }], customData: { user_id: u.id }, customer: email ? { email } : undefined, settings: { displayMode: "overlay", theme: host.themeIsLight && host.themeIsLight() ? "light" : "dark" } });
  }
  const PRO_LIST = [
    ["🤖", "Unlimited AI help", "Hints, \"explain my error\" and practice questions with no daily limit and no ads."],
    ["📝", "Practice exams any time", "As many timed exam questions as you like, marked against a mark scheme."],
    ["🎨", "Every theme and buddy", "All the themes and their buddies, kept for good."],
    ["💾", "Unlimited saved programs", "Keep as many programs as you want."],
    ["🏫", "For teachers", "Unlimited classes and students, any number of tasks a day, AI-written tasks and exam marking, and grade exports (CSV and PDF)."],
  ];
  function closePro() { const m = $("#proModal"); if (m) m.hidden = true; }
  async function renderPro() {
    const m = $("#proModal"); if (!m) return;
    const pro = on() && state && state.pro;
    const until = state && state.pro_until ? new Date(state.pro_until).toLocaleDateString() : "";
    m.querySelector(".pro-status").innerHTML = !on() ? "<p>Everything in PseudoIDE is free right now.</p>"
      : pro ? `<p class="pro-on">✓ You have PseudoIDE Pro${until ? ` until ${esc(until)}` : ""}. Thank you for supporting PseudoIDE!</p>`
        : `<p>You're on the free plan.${state && !state.guest ? ` AI help left today: <b>${remaining("ai_help")}</b>${credits("ai_help") ? ` (+${credits("ai_help")} from ads)` : ""}.` : ""}</p>`;
    const buy = m.querySelector(".pro-buy");
    buy.hidden = !on() || !!pro;
    if (buy.hidden) return;
    buy.querySelectorAll("[data-buy] small").forEach((s) => { s.textContent = "…"; });
    const prices = await localPrices();
    buy.querySelector('[data-buy="monthly"] small').textContent = prices && prices.monthly ? `${prices.monthly} a month` : "See price at checkout";
    buy.querySelector('[data-buy="yearly"] small').textContent = prices && prices.yearly ? `${prices.yearly} a year` : "See price at checkout";
  }
  async function openPro() {
    await conf();
    let m = $("#proModal");
    if (!m) {
      m = document.createElement("div");
      m.className = "modal"; m.id = "proModal";
      m.innerHTML = `<div class="modal-card pro-card" role="dialog" aria-modal="true" aria-labelledby="proTitle">
        <div class="modal-head"><div><div class="modal-title" id="proTitle">⭐ PseudoIDE Pro</div><div class="modal-sub">For Cambridge O Level 2210 and IGCSE 0478 students and teachers.</div></div><button class="btn icon" data-close title="Close (Esc)">${X}</button></div>
        <div class="pro-body"><div class="pro-status"></div>
        <ul class="pro-list">${PRO_LIST.map(([i, t, d]) => `<li><span>${i}</span><div><b>${esc(t)}</b><p>${esc(d)}</p></div></li>`).join("")}</ul>
        <p class="plan-muted">Always free: writing and running code, the editor, examples, the syntax guide and joining a class.</p>
        <div class="pro-buy"><button class="btn accent" data-buy="yearly">Yearly <small>…</small></button><button class="btn" data-buy="monthly">Monthly <small>…</small></button>
        <p class="plan-muted">Prices are in your local currency. Cancel any time. Bought in the Android app? Pro works here too when you sign in with the same account.</p></div></div></div>`;
      m.addEventListener("click", (e) => {
        if (e.target === m || e.target.closest("[data-close]")) { closePro(); return; }
        const b = e.target.closest("[data-buy]");
        if (b) checkout(b.dataset.buy);
      });
      m.addEventListener("keydown", (e) => { if (e.key === "Escape") closePro(); });
      document.body.appendChild(m);
    }
    m.hidden = false;
    await refresh();
    renderPro();
    const f = m.querySelector("[data-buy]:not([hidden])") || m.querySelector("[data-close]"); if (f) f.focus();
  }

  /** The small "Pro" / "Free" button in the top bar (only when monetization is on). */
  function renderBadge() {
    const b = $("#btnPro");
    if (!b) return;
    b.hidden = !on();
    if (b.hidden) return;
    b.innerHTML = `<span aria-hidden="true">⭐</span><span class="pro-txt"> ${state.pro ? "Pro" : "Get Pro"}</span>`;
    b.setAttribute("aria-label", state.pro ? "PseudoIDE Pro" : "Get PseudoIDE Pro");
    b.classList.toggle("is-pro", !!state.pro);
  }

  function init(h) {
    host = h || {};
    const b = $("#btnPro");
    if (b) b.addEventListener("click", openPro);
    conf().then((c) => { if (c.enabled) refresh(); });
  }

  window.Plan = {
    init, conf, refresh, onChange, on, isPro, remaining, credits, limit, authHeaders, handleApi, handleDbError, limitOf,
    limitSheet, watchAd, allowPrograms, themeAllowed, themeUnlockLeft, openPro, FREE_THEMES, state: () => state,
  };
})();
