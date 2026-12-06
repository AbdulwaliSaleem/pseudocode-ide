/**
 * Edit profile (src/app/profile.tsx): name, username, bio and picture, saved to the same Supabase `profiles` row
 * the website uses (migration 006). Pictures are 256 px square JPEGs at avatars/<user id>/avatar.jpg (public bucket).
 */
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { tr } from '@/i18n';

import { getSupabase } from './supabase';

const AVATAR = (uid: string) => `${uid}/avatar.jpg`;
export const BIO_MAX = 200;

async function client() {
  const sb = await getSupabase();
  if (!sb) throw new Error(tr("Can't reach the server. Check your internet connection."));
  return sb;
}

/** A square crop of a new photo or one from the gallery, shrunk to 256 px. Null if cancelled. */
export async function pickAvatar(from: 'camera' | 'library'): Promise<string | null> {
  if (from === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error(tr('To take a photo, allow PseudoIDE to use the camera in your phone settings. Or choose a photo instead.'));
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: true, aspect: [1, 1] };
  const r = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  // Centre square, in case the picker didn't crop (web, some galleries).
  const side = Math.min(a.width, a.height);
  const crop = a.width !== a.height ? [{ crop: { originX: (a.width - side) / 2, originY: (a.height - side) / 2, width: side, height: side } }] : [];
  const out = await manipulateAsync(a.uri, [...crop, { resize: { width: 256, height: 256 } }], { compress: 0.8, format: SaveFormat.JPEG, base64: true });
  if (!out.base64) throw new Error(tr("Couldn't read that photo."));
  return out.base64;
}

function toBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function uploadAvatar(uid: string, b64: string): Promise<void> {
  const sb = await client();
  const up = await sb.storage.from('avatars').upload(AVATAR(uid), toBytes(b64), { contentType: 'image/jpeg', upsert: true });
  if (up.error) throw new Error(tr("Couldn't save your picture. Please try again."));
  const url = `${sb.storage.from('avatars').getPublicUrl(AVATAR(uid)).data.publicUrl}?v=${Date.now()}`;
  const { error } = await sb.from('profiles').update({ avatar_url: url }).eq('id', uid);
  if (error) throw new Error(tr("Couldn't save your picture. Please try again."));
}

export async function removeAvatar(uid: string): Promise<void> {
  const sb = await client();
  await sb.storage.from('avatars').remove([AVATAR(uid)]);
  const { error } = await sb.from('profiles').update({ avatar_url: null }).eq('id', uid);
  if (error) throw new Error(tr('Something went wrong. Please try again.'));
}

export async function saveProfile(uid: string, f: { first: string; last: string; bio: string }): Promise<void> {
  const sb = await client();
  const first = f.first.trim(), last = f.last.trim();
  const { error } = await sb.from('profiles').update({
    first_name: first, last_name: last, full_name: `${first} ${last}`.trim(), bio: f.bio.trim().slice(0, BIO_MAX) || null,
  }).eq('id', uid);
  if (error) throw new Error(tr("Couldn't save your profile. Please try again."));
}

/** Checks and saves a new username (database function set_my_username). */
export async function changeUsername(username: string): Promise<string> {
  const u = username.trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,20}$/.test(u)) throw new Error(tr('Usernames are 3 to 20 letters, numbers, dots or underscores.'));
  const sb = await client();
  const { data, error } = await sb.rpc('set_my_username', { p_username: u });
  if (error) throw new Error(/taken|duplicate|unique/i.test(error.message) ? tr('That username is taken. Try another one.') : tr("Couldn't change your username. Please try again."));
  return (data as string) || u;
}
