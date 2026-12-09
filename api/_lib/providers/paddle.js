// Paddle Billing webhook (website checkout; Paddle works for sellers in Pakistan, Stripe does not).
// In Paddle → Developer tools → Notifications, add a destination
//   https://pseudocodecompiler.vercel.app/api/billing-webhook?provider=paddle
// for the subscription.* events, and put its secret key in the env var PADDLE_WEBHOOK_SECRET.
// The website opens the checkout with customData { user_id: <Supabase user id> } (js/plan.js), so every
// subscription carries the user id. Signature: Paddle-Signature: ts=<unix>;h1=<hex HMAC-SHA256 of "ts:rawBody">.
const crypto = require("crypto");

const TOLERANCE_S = 5 * 60;

function verify(req, raw) {
  const secret = process.env.PADDLE_WEBHOOK_SECRET;
  const header = String(req.headers["paddle-signature"] || "");
  if (!secret || !header || typeof raw !== "string") return false;
  const parts = Object.fromEntries(header.split(";").map((kv) => kv.split("=").map((x) => x.trim())).filter((kv) => kv.length === 2));
  const ts = Number(parts.ts);
  if (!ts || Math.abs(Date.now() / 1000 - ts) > TOLERANCE_S || !parts.h1) return false;
  const want = crypto.createHmac("sha256", secret).update(`${parts.ts}:${raw}`).digest("hex");
  const a = Buffer.from(want), b = Buffer.from(String(parts.h1));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const ACTIVE = new Set(["active", "trialing", "past_due"]);
const GRACE_MS = 3 * 24 * 3600 * 1000; // a renewal webhook can be a little late

function changes(body) {
  const type = body && body.event_type, d = body && body.data;
  if (!d || typeof type !== "string" || !type.startsWith("subscription.")) return [];
  const userId = d.custom_data && d.custom_data.user_id;
  if (!userId) return [];
  const ref = `paddle:${d.id || ""}`.slice(0, 200);
  if (ACTIVE.has(d.status)) {
    const end = d.current_billing_period && Date.parse(d.current_billing_period.ends_at);
    return [{ userId, source: "paddle", expires: end ? end + GRACE_MS : Date.now() + 32 * 24 * 3600 * 1000, ref }];
  }
  if (d.status === "canceled" || d.status === "paused") return [{ userId, source: "paddle", expires: Date.now(), ref }];
  return [];
}

module.exports = { name: "paddle", verify, changes };
