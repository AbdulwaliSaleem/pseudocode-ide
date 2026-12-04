// Public settings for the browser. The Supabase anon key is designed to be public:
// what each user can read or change is enforced by row level security in the database
// (see supabase/schema.sql). It still lives in Vercel, not in the code.
module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "public, max-age=300");
  const url = process.env.SUPABASE_URL || "";
  const anonKey = process.env.SUPABASE_ANON_KEY || "";
  res.status(200).json({ supabase: url && anonKey ? { url, anonKey } : null });
};
