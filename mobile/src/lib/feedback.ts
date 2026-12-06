/**
 * "Report a problem" and "Rate the app". Reports go to the Supabase `feedback` table (migration 005), which only the
 * owner can read. Rating uses the in-app review sheet when the store allows it, otherwise opens the store page.
 */
import Constants from 'expo-constants';
import * as StoreReview from 'expo-store-review';
import { Linking, Platform } from 'react-native';

import { getSupabase } from './supabase';
import { tr } from '@/i18n';

export const PLAY_ID = 'com.abdulwalisaleem.pseudoide';
export const appVersion = () => Constants.expoConfig?.version ?? '';
export const platformInfo = () => `${Platform.OS} ${String(Platform.Version)}`.slice(0, 80);

export async function sendReport(message: string, contact: string): Promise<void> {
  const sb = await getSupabase();
  if (!sb) throw new Error(tr("Can't send right now. Check your internet connection and try again."));
  const { data } = await sb.auth.getSession();
  const { error } = await sb.from('feedback').insert({
    message: message.trim().slice(0, 4000),
    contact: contact.trim().slice(0, 200) || null,
    app_version: appVersion(),
    platform: platformInfo(),
    user_id: data.session?.user.id ?? null,
  });
  if (error) throw new Error(tr("Couldn't send it. Please try again in a moment."));
}

export async function rateApp(): Promise<void> {
  try {
    if (await StoreReview.hasAction()) { await StoreReview.requestReview(); return; }
  } catch { /* fall back to the store page */ }
  const url = Platform.OS === 'android' ? `market://details?id=${PLAY_ID}` : `https://play.google.com/store/apps/details?id=${PLAY_ID}`;
  Linking.openURL(url).catch(() => Linking.openURL(`https://play.google.com/store/apps/details?id=${PLAY_ID}`).catch(() => {}));
}
