/**
 * Anonymous usage counts: which features get used, so the owner knows what to improve.
 * Each feature name is sent at most once per app launch to Supabase `app_events` (migration 005) with only the
 * platform, the app version and the day. No user id, device id, code or text. Off switch: Settings → Share
 * anonymous usage counts (`settings.analytics`, applied by SettingsProvider through `setAnalyticsEnabled`).
 */
import Constants from 'expo-constants';
import { Platform } from 'react-native';

import { getSupabase } from './supabase';

let enabled = false;
const sent = new Set<string>();

export function setAnalyticsEnabled(on: boolean) { enabled = on; }

/** Feature names: lower case letters and _ only (checked by the table), e.g. 'run', 'flows', 'buddy_ask'. */
export function track(name: string) {
  if (!enabled || sent.has(name) || !/^[a-z_]{1,40}$/.test(name)) return;
  sent.add(name);
  const platform = Platform.OS === 'android' || Platform.OS === 'ios' || Platform.OS === 'web' ? Platform.OS : null;
  getSupabase().then((sb) => sb?.from('app_events').insert({
    name, platform, app_version: (Constants.expoConfig?.version ?? '').slice(0, 20) || null,
  })).then((r) => { if (r?.error) sent.delete(name); }, () => sent.delete(name));
}
