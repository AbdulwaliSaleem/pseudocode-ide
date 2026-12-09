// Server-side plan checks (version 1.1 monetization). Used by api/buddy.js, api/ad-reward.js and
// api/billing-webhook.js. Files in api/_lib are not Vercel routes (the leading underscore keeps them private).
//
// Everything is OFF unless the Vercel env var MONETIZATION_ENABLED is "1" (and, in the database,
// app_config.monetization_enabled is true; see supabase/migrations/008_monetization.sql).
//
// Env vars:
//   SUPABASE_URL, SUPABASE_ANON_KEY      already used by api/config.js
//   SUPABASE_SERVICE_ROLE_KEY            SECRET. Only for granting ad credits, setting Pro and refunds.
//                                        A legacy service_role JWT or a new sb_secret_… key both work.

const enabled = () => process.env.MONETIZATION_ENABLED === "1";
const base = () => String(process.env.SUPABASE_URL || "").replace(/\/$/, "");

function headers(token, service) {
  const anon = process.env.SUPABASE_ANON_KEY || "";
  const svc = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
  const key = service ? svc : anon;
  if (!base() || !key) { const e = new Error("Supabase is not configured on the server"); e.status = 503; throw e; }
  const h = { apikey: key, "Content-Type": "application/json" };
  // New-style secret keys (sb_secret_…) are not JWTs: send them only as apikey.
  if (service) { if (!svc.startsWith("sb_secret_")) h.Authorization = `Bearer ${svc}`; }
  else h.Authorization = `Bearer ${token}`;
  return h;
}

async function rpc(name, args, { token, service } = {}) {
  const r = await fetch(`${base()}/rest/v1/rpc/${name}`, { method: "POST", headers: headers(token, service), body: JSON.stringify(args || {}) });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const e = new Error((data && data.message) || `Supabase error ${r.status}`);
    e.status = r.status; e.details = data && data.details;
    throw e;
  }
  return data;
}

/** The Supabase access token from "Authorization: Bearer …", or "". */
function bearer(req) {
  const h = String((req.headers && (req.headers.authorization || req.headers.Authorization)) || "");
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m ? m[1].trim() : "";
}

/** The user id inside a token that Supabase has already accepted (we never trust it before that). */
function subOf(token) {
  try { return JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8")).sub || null; } catch { return null; }
}

/** Use one go of a daily feature for the signed-in user. Supabase checks the token. */
const consume = (token, feature) => rpc("consume_feature", { p_feature: feature }, { token });
/** Give a use back after the AI failed (service role). */
const refund = (userId, feature, source) => rpc("refund_feature", { p_user: userId, p_feature: feature, p_source: source }, { service: true });
/** One verified rewarded ad (service role). */
const grantAd = (userId, feature, txn, adUnit) => rpc("grant_ad_reward", { p_user: userId, p_feature: feature, p_txn: txn, p_ad_unit: adUnit || null }, { service: true });
/** Pro until `expires` (Date or null for no end) from a purchase provider (service role). */
const setPro = (userId, source, expires, ref) => rpc("set_entitlement", { p_user: userId, p_source: source, p_expires: expires ? new Date(expires).toISOString() : null, p_ref: ref || null }, { service: true });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const REWARD = /^(ai_help|ai_task|exam|mark_exam|class_create|task_create|(theme|skin):[a-z0-9_-]{1,40})$/;

/** Wording for the "you've used today's free …" sheet, kept the same on the website and in the app. */
const LABELS = {
  ai_help: "AI help", ai_task: "AI-written tasks", exam: "practice exam", mark_exam: "exam marking",
  class_create: "classes", task_create: "tasks for this class", export: "grade exports", programs: "saved programs",
  class_students: "class places",
};

module.exports = { enabled, rpc, bearer, subOf, consume, refund, grantAd, setPro, UUID, REWARD, LABELS };
