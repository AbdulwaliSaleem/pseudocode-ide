/**
 * Photos and PDFs of a question or mark scheme for "Use my question" (api/buddy.js mode "convert" takes
 * { mime, data } with base64 data; the server allows about 3 MB for the question and mark scheme together).
 * Photos are shrunk to 1600 px wide JPEGs first, so a phone photo is a few hundred KB instead of several MB.
 * No storage permission is needed: Android's photo picker and file picker hand over just the chosen file.
 */
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { manipulateAsync, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { Platform } from 'react-native';
import { tr } from '@/i18n';

export type Picked = { name: string; mime: string; data: string };
/** The server's limit on the base64 text of both files together (api/buddy.js). */
export const MAX_B64 = 4_000_000;

async function shrink(uri: string, width: number, name: string): Promise<Picked> {
  const r = await manipulateAsync(uri, width > 1600 ? [{ resize: { width: 1600 } }] : [], { compress: 0.7, format: SaveFormat.JPEG, base64: true });
  if (!r.base64) throw new Error(tr("Couldn't read that photo."));
  return { name, mime: 'image/jpeg', data: r.base64 };
}

/** Returns null if the person cancelled. */
export async function pickPhoto(from: 'camera' | 'library'): Promise<Picked | null> {
  if (from === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error(tr('To take a photo, allow PseudoIDE to use the camera in your phone settings. Or choose a photo instead.'));
  }
  const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1, allowsEditing: from === 'camera' };
  const r = from === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  return shrink(a.uri, a.width, a.fileName || (from === 'camera' ? 'Photo' : 'Picture'));
}

export async function pickDocument(): Promise<Picked | null> {
  const r = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'image/*'], copyToCacheDirectory: true, multiple: false });
  if (r.canceled || !r.assets?.[0]) return null;
  const a = r.assets[0];
  const mime = a.mimeType || (/\.pdf$/i.test(a.name) ? 'application/pdf' : 'image/jpeg');
  if (mime.startsWith('image/')) return shrink(a.uri, 4000, a.name);
  if (mime !== 'application/pdf') throw new Error(tr('Choose a PDF or a photo.'));
  if ((a.size ?? 0) > 2_900_000) throw new Error(tr('That PDF is over 3 MB. Try a single page, or take a photo of the question instead.'));
  return { name: a.name, mime, data: Platform.OS === 'web' ? await webBase64(a.uri) : await new File(a.uri).base64() };
}

/** The web build (used for testing) gets a blob: URL, which expo-file-system can't read. */
async function webBase64(uri: string): Promise<string> {
  const blob = await (await fetch(uri)).blob();
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] ?? '');
    r.onerror = () => rej(new Error(tr("Couldn't read that file.")));
    r.readAsDataURL(blob);
  });
}
