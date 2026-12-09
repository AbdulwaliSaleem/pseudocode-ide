// Local testing only: a fake of the free plan, ad credits and Pro (migration 008), kept in memory.
// Loaded by `node tools/serve.js 5791 --mock-pay` (use it with --mock-ai and http://localhost:5791/?mock=supabase).
// It copies the rules in supabase/migrations/008_monetization.sql; if you change those, change this too.
//
// - api/_lib/billing.js is patched, so api/buddy.js meters AI with this store instead of Supabase.
//   Tokens are the fake ones from tools/dev/supabase-mock.js: "mock.<base64url {sub}>.x".
// - POST /api/dev-billing { op, uid, ... } is used by the fake Supabase in the browser and by the fake
//   ad / checkout in js/plan.js. ops: plan, consume, grant, setPro, check, reset, enable.
const billing = require("../../api/_lib/billing.js");

const LIMITS = { ai_help: 3, ai_task: 0, exam: 1, mark_exam: 1, task_create: 1, classes: 1, class_students: 30, programs: 10, max_ad_credits: 5 };
const DAILY = ["ai_help", "ai_task", "exam", "mark_exam"];
let st;
function reset() { st = { enabled: true, pro: {}, used: {}, credits: {}, unlocks: {}, txns: new Set() }; }
reset();

const day = () => new Date().toISOString().slice(0, 10);
const k = (uid, f) => `${uid}|${f}|${day()}`;
const isPro = (uid) => !!st.pro[uid];
const credits = (uid, f) => (st.credits[uid] && st.credits[uid][f]) || 0;
function take(uid, f) { if (credits(uid, f) > 0) { st.credits[uid][f] -= 1; return true; } return false; }

function consume(uid, f) {
  if (!DAILY.includes(f)) throw Object.assign(new Error("Unknown feature " + f), { status: 400 });
  if (!st.enabled) return { allowed: true, source: "off", feature: f };
  if (isPro(uid)) return { allowed: true, source: "pro", feature: f };
  const lim = LIMITS[f], n = st.used[k(uid, f)] || 0;
  if (n < lim) { st.used[k(uid, f)] = n + 1; return { allowed: true, source: "free", feature: f, limit: lim, remaining: lim - n - 1, credits: credits(uid, f) }; }
  if (take(uid, f)) return { allowed: true, source: "credit", feature: f, limit: lim, remaining: 0, credits: credits(uid, f) };
  return { allowed: false, source: "none", feature: f, limit: lim, remaining: 0, credits: 0 };
}
function refund(uid, f, source) {
  if (source === "free") st.used[k(uid, f)] = Math.max(0, (st.used[k(uid, f)] || 0) - 1);
  if (source === "credit") { st.credits[uid] = st.credits[uid] || {}; st.credits[uid][f] = credits(uid, f) + 1; }
}
function grant(uid, f, txn) {
  if (txn && st.txns.has(txn)) return { ok: true, duplicate: true };
  if (txn) st.txns.add(txn);
  if (f.includes(":")) { const [kind, item] = f.split(":"); (st.unlocks[uid] = st.unlocks[uid] || {})[`${kind}:${item}`] = Date.now() + 24 * 3600 * 1000; return { ok: true, unlocked: f }; }
  st.credits[uid] = st.credits[uid] || {};
  st.credits[uid][f] = Math.min(credits(uid, f) + 1, LIMITS.max_ad_credits);
  return { ok: true, credits: st.credits[uid][f] };
}
function plan(uid, extra = {}) {
  const used = {};
  DAILY.forEach((f) => { if (st.used[k(uid, f)] != null) used[f] = st.used[k(uid, f)]; });
  const unlocks = Object.entries(st.unlocks[uid] || {}).filter(([, t]) => t > Date.now()).map(([key, t]) => ({ kind: key.split(":")[0], item: key.split(":")[1], expires_at: new Date(t).toISOString() }));
  return { enabled: st.enabled, pro: isPro(uid), pro_until: null, pro_source: isPro(uid) ? "manual" : null, day: day(), limits: LIMITS, used, credits: { ...(st.credits[uid] || {}) }, unlocks, classes: extra.classes || 0 };
}
/** The triggers. ctx: { count, before } from the fake browser database. Returns null or { message, details }. */
function check(uid, what, ctx = {}) {
  if (!st.enabled || isPro(uid)) return null;
  const err = (f, message) => ({ message, details: `plan_limit:${f}` });
  if (what === "class_create" && ctx.count >= LIMITS.classes && !take(uid, "class_create")) return err("class_create", `The free plan has ${LIMITS.classes} class. Watch a short ad for one more, or get PseudoIDE Pro.`);
  if (what === "task_create" && ctx.count >= LIMITS.task_create && !take(uid, "task_create")) return err("task_create", `The free plan sets ${LIMITS.task_create} task a day for each class. Watch a short ad for one more, or get PseudoIDE Pro.`);
  if (what === "class_students" && ctx.count >= LIMITS.class_students) return err("class_students", `This class is full (${LIMITS.class_students} students on the free plan). Ask your teacher.`);
  if (what === "programs" && ctx.count > LIMITS.programs && ctx.count > (ctx.before || 0)) return err("programs", `The free plan keeps ${LIMITS.programs} programs. Delete one, or get PseudoIDE Pro for unlimited programs.`);
  if (what === "export") return err("export", "Exporting grades is part of PseudoIDE Pro.");
  return null;
}

// Patch the server helpers so api/buddy.js uses this store.
billing.consume = async (token, feature) => { const uid = billing.subOf(token); if (!uid) throw Object.assign(new Error("Invalid JWT"), { status: 401 }); return consume(uid, feature); };
billing.refund = async (uid, f, source) => refund(uid, f, source);
billing.grantAd = async (uid, f, txn) => grant(uid, f, txn);
billing.setPro = async (uid, source, expires) => { st.pro[uid] = !expires || new Date(expires).getTime() > Date.now(); };
process.env.MONETIZATION_ENABLED = "1";
process.env.WEB_ADS_PROVIDER = process.env.WEB_ADS_PROVIDER || "mock";
process.env.BILLING_MOCK = "1";

/** POST /api/dev-billing */
function route(req, res) {
  const b = req.body || {};
  const ok = (o) => res.status(200).json(o == null ? {} : o);
  const uid = String(b.uid || "");
  switch (b.op) {
    case "plan": return ok(plan(uid, b));
    case "consume": try { return ok(consume(uid, b.feature)); } catch (e) { return res.status(400).json({ message: e.message }); }
    case "grant": return ok(grant(uid, String(b.feature || ""), b.txn));
    case "setPro": st.pro[uid] = b.on !== false; return ok({ pro: st.pro[uid] });
    case "check": return ok({ error: check(uid, b.what, b) });
    case "enable": st.enabled = b.on !== false; return ok({ enabled: st.enabled });
    case "reset": reset(); return ok({});
    default: return res.status(400).json({ error: "Unknown op" });
  }
}

module.exports = { route, consume, grant, check, plan, reset, LIMITS };
