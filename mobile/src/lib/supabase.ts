/**
 * Supabase client for the app. Same project and same tables as the website (see ../supabase/schema.sql);
 * row level security decides what each user can see, so the public anon key is fine here.
 */
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { getSupabaseConfig } from './config';

let client: Promise<SupabaseClient | null> | null = null;

export function getSupabase(): Promise<SupabaseClient | null> {
  if (client) return client;
  client = getSupabaseConfig().then((cfg) => {
    if (!cfg) { client = null; return null; }
    const sb = createClient(cfg.url, cfg.anonKey, {
      auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
    });
    // Supabase's recommended setup for React Native: only refresh tokens while the app is open.
    AppState.addEventListener('change', (state) => {
      if (state === 'active') sb.auth.startAutoRefresh();
      else sb.auth.stopAutoRefresh();
    });
    return sb;
  });
  return client;
}
