/**
 * Where the app finds the website and Supabase.
 *
 * - EXPO_PUBLIC_SITE_URL (optional): the live website. Default https://pseudocodecompiler.vercel.app
 * - EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY (optional): if not set, the app asks the
 *   website's /api/config for them, the same way the website does. So no keys live in the app's code.
 *
 * EXPO_PUBLIC_* values are bundled into the app and are NOT secret. Never put the Gemini key or the
 * Supabase service-role key here. See mobile/.env.example.
 */
export const SITE_URL = (process.env.EXPO_PUBLIC_SITE_URL || 'https://pseudocodecompiler.vercel.app').replace(/\/$/, '');

export type SupabaseConfig = { url: string; anonKey: string };

let cached: Promise<SupabaseConfig | null> | null = null;

export function getSupabaseConfig(): Promise<SupabaseConfig | null> {
  if (cached) return cached;
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
  if (url && anonKey) return (cached = Promise.resolve({ url, anonKey }));
  cached = fetch(`${SITE_URL}/api/config`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => (j && j.supabase ? (j.supabase as SupabaseConfig) : null))
    .catch(() => {
      cached = null; // offline: try again next time
      return null;
    });
  return cached;
}

/** Public pages on the website that the stores and the app link to. */
export const PRIVACY_URL = `${SITE_URL}/privacy.html`;
export const DELETE_ACCOUNT_URL = `${SITE_URL}/delete-account.html`;
