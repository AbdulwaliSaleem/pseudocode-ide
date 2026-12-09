// Vercel function: purchase webhooks that turn PseudoIDE Pro on or off.
//   POST /api/billing-webhook?provider=revenuecat   (Android: Google Play Billing through RevenueCat)
//   POST /api/billing-webhook?provider=paddle       (website: Paddle Billing)
// Each provider lives in api/_lib/providers/<name>.js with verify(req, rawBody) and changes(json) → a list of
// { userId, source, expires, ref }. To swap or add a provider, add a file there and to PROVIDERS below.
// Pro is written with set_entitlement() using the Supabase service role (SUPABASE_SERVICE_ROLE_KEY).

const billing = require("./_lib/billing.js");
const PROVIDERS = { revenuecat: require("./_lib/providers/revenuecat.js"), paddle: require("./_lib/providers/paddle.js") };

function readRaw(req) {
  if (typeof req.rawBody === "string") return Promise.resolve(req.rawBody); // tools/serve.js
  return new Promise((resolve, reject) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (c) => { raw += c; if (raw.length > 1e6) req.destroy(); });
    req.on("end", () => resolve(raw));
    req.on("error", reject);
  });
}

async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const name = new URL(req.url, "http://x").searchParams.get("provider") || process.env.BILLING_PROVIDER || "revenuecat";
  const provider = PROVIDERS[name];
  if (!provider) return res.status(404).json({ error: "Unknown provider" });
  const raw = await readRaw(req); // Paddle signs the exact bytes, so read them before any parsing
  if (!provider.verify(req, raw)) return res.status(401).json({ error: "Unauthorized" });
  let body;
  try { body = JSON.parse(raw); } catch { return res.status(400).json({ error: "Bad JSON" }); }
  const list = provider.changes(body).filter((c) => billing.UUID.test(String(c.userId || "")));
  try {
    for (const c of list) await billing.setPro(c.userId, c.source, c.expires, c.ref);
  } catch (e) {
    console.error("set_entitlement failed", e.status, e.message);
    if (e.status && e.status < 500) return res.status(200).json({ ok: true, applied: 0 }); // e.g. a deleted account
    return res.status(500).json({ error: "Try again" }); // the provider retries
  }
  return res.status(200).json({ ok: true, applied: list.length });
}

module.exports = handler;
