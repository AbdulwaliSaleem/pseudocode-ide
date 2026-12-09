// Public settings for the browser. The Supabase anon key is designed to be public:
// what each user can read or change is enforced by row level security in the database
// (see supabase/schema.sql). It still lives in Vercel, not in the code.
// "monetization" (version 1.1) is also public: the switch, the web ad provider and Paddle's client-side token and
// price ids (Paddle client tokens are made to be used in the browser). Secrets never go here.
module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "public, max-age=300");
  const env = process.env;
  const url = env.SUPABASE_URL || "";
  const anonKey = env.SUPABASE_ANON_KEY || "";
  res.status(200).json({
    supabase: url && anonKey ? { url, anonKey } : null,
    monetization: {
      enabled: env.MONETIZATION_ENABLED === "1",
      mock: env.BILLING_MOCK === "1", // only tools/serve.js --mock-pay sets this
      webAds: env.WEB_ADS_PROVIDER || "none", // "none" until a web rewarded-ad provider is set up (docs/monetization.md)
      paddle: env.PADDLE_CLIENT_TOKEN ? {
        token: env.PADDLE_CLIENT_TOKEN,
        environment: env.PADDLE_ENV === "production" ? "production" : "sandbox",
        monthly: env.PADDLE_PRICE_MONTHLY || "",
        yearly: env.PADDLE_PRICE_YEARLY || "",
      } : null,
    },
  });
};
