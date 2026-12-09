// Vercel function: AdMob rewarded-ad Server-Side Verification (SSV) callback.
//
// Google calls GET /api/ad-reward?ad_network=…&ad_unit=…&custom_data=<feature>&key_id=…&reward_amount=…
//   &reward_item=…&timestamp=…&transaction_id=…&user_id=<Supabase user id>&signature=…
// after a user has watched a rewarded ad to the end. We check Google's ECDSA signature with the public keys at
// https://www.gstatic.com/admob/reward/verifier-keys.json, then grant ONE credit (or a 24-hour theme unlock)
// with grant_ad_reward() in Supabase. The transaction id makes replays harmless.
//
// The phone app sets user_id and custom_data with ServerSideVerificationOptions (mobile/src/plan/ads.ts).
// Set this URL in AdMob → Apps → the rewarded ad unit → Server-side verification. See docs/monetization.md.
// Answers 200 for anything Google should not retry; 400/403 for a bad signature.

const crypto = require("crypto");
const billing = require("./_lib/billing.js");

const KEYS_URL = "https://www.gstatic.com/admob/reward/verifier-keys.json";
let keyCache = { at: 0, keys: null };

async function verifierKeys(force) {
  if (!force && keyCache.keys && Date.now() - keyCache.at < 6 * 3600 * 1000) return keyCache.keys;
  const r = await fetch(KEYS_URL);
  if (!r.ok) throw new Error("Could not load AdMob verifier keys: " + r.status);
  const j = await r.json();
  const keys = new Map((j.keys || []).map((k) => [String(k.keyId), k.pem]));
  keyCache = { at: Date.now(), keys };
  return keys;
}

/** Checks an SSV query string (everything after "?"). Exported for the tests. */
async function verifySsv(query, getKeys = verifierKeys) {
  const i = query.indexOf("&signature=");
  if (i < 0) return { ok: false, why: "no signature" };
  const message = query.slice(0, i);
  const params = new URLSearchParams(query);
  const signature = params.get("signature"), keyId = params.get("key_id");
  if (!signature || !keyId) return { ok: false, why: "no signature" };
  let pem = (await getKeys(false)).get(keyId);
  if (!pem) pem = (await getKeys(true)).get(keyId); // Google rotates keys now and then
  if (!pem) return { ok: false, why: "unknown key" };
  const ok = crypto.verify("sha256", Buffer.from(message, "utf8"), { key: pem, dsaEncoding: "der" }, Buffer.from(signature, "base64url"));
  return ok ? { ok: true, params } : { ok: false, why: "bad signature" };
}

async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const query = String(req.url || "").split("?")[1] || "";
  let v;
  try { v = await verifySsv(query); } catch (e) { console.error("SSV keys", e.message); return res.status(503).json({ error: "Try again" }); }
  if (!v.ok) { console.warn("SSV rejected:", v.why); return res.status(403).json({ error: "Invalid signature" }); }

  const p = v.params;
  const userId = p.get("user_id") || "", feature = p.get("custom_data") || "", txn = p.get("transaction_id") || "";
  // AdMob's "Verify URL" test and ads shown without our options have no user: accept, grant nothing.
  if (!billing.UUID.test(userId) || !billing.REWARD.test(feature) || !txn) return res.status(200).json({ ok: true, granted: false });
  const ts = Number(p.get("timestamp"));
  if (ts && Math.abs(Date.now() - ts) > 24 * 3600 * 1000) return res.status(200).json({ ok: true, granted: false, why: "too old" });
  try {
    const r = await billing.grantAd(userId, feature, txn, p.get("ad_unit"));
    return res.status(200).json({ ok: true, granted: !r.duplicate });
  } catch (e) {
    console.error("grant_ad_reward failed", e.status, e.message);
    // A deleted account or an unknown reward will never work: don't make Google retry it.
    if (e.status && e.status < 500) return res.status(200).json({ ok: true, granted: false });
    return res.status(500).json({ error: "Try again" });
  }
}

module.exports = handler;
module.exports.verifySsv = verifySsv;
