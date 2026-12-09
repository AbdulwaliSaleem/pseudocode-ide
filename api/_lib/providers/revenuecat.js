// RevenueCat webhook (Google Play Billing in the Android app; it can also forward Paddle web purchases).
// In RevenueCat → Project → Integrations → Webhooks, set the URL to
//   https://pseudocodecompiler.vercel.app/api/billing-webhook?provider=revenuecat
// and the Authorization header to the value of the env var REVENUECAT_WEBHOOK_AUTH.
// The app logs in to RevenueCat with the Supabase user id, so app_user_id is that id.
const crypto = require("crypto");

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };

function verify(req) {
  const secret = process.env.REVENUECAT_WEBHOOK_AUTH;
  if (!secret) return false;
  const got = String(req.headers.authorization || "");
  return same(got, secret) || same(got, `Bearer ${secret}`);
}

const SOURCE = { PLAY_STORE: "google_play", APP_STORE: "app_store", MAC_APP_STORE: "app_store", PADDLE: "paddle", STRIPE: "web", RC_BILLING: "web" };
const GRANT = new Set(["INITIAL_PURCHASE", "RENEWAL", "PRODUCT_CHANGE", "UNCANCELLATION", "NON_RENEWING_PURCHASE", "SUBSCRIPTION_EXTENDED", "TEMPORARY_ENTITLEMENT_GRANT"]);

/** The Pro changes in one webhook body: [{ userId, source, expires (ms or null), ref }]. */
function changes(body) {
  const ev = body && body.event;
  if (!ev || typeof ev !== "object") return [];
  const source = SOURCE[ev.store] || "revenuecat";
  const ref = `rc:${ev.product_id || ""}:${ev.id || ""}`.slice(0, 200);
  const now = Date.now();
  if (GRANT.has(ev.type)) return [{ userId: ev.app_user_id, source, expires: ev.expiration_at_ms || null, ref }];
  // Refunds end Pro at once; a normal cancellation keeps it to the end of the paid period (no change now).
  if (ev.type === "EXPIRATION" || (ev.type === "CANCELLATION" && ev.cancel_reason === "CUSTOMER_SUPPORT")) return [{ userId: ev.app_user_id, source, expires: now, ref }];
  if (ev.type === "TRANSFER") return (ev.transferred_from || []).map((u) => ({ userId: u, source, expires: now, ref }));
  return []; // TEST, BILLING_ISSUE, SUBSCRIBER_ALIAS, …
}

module.exports = { name: "revenuecat", verify, changes };
