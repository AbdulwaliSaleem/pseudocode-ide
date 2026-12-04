/** Tiny typed wrapper around AsyncStorage. All app keys start with "pseudoide." (see docs/DATA.md). */
import AsyncStorage from '@react-native-async-storage/async-storage';

export const KEYS = {
  programs: 'pseudoide.programs.v1',
  currentProgram: 'pseudoide.currentProgram.v1',
  settings: 'pseudoide.settings.v1',
  files: 'pseudoide.files.v1',
} as const;

export async function loadJSON<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export async function saveJSON(key: string, value: unknown): Promise<void> {
  try { await AsyncStorage.setItem(key, JSON.stringify(value)); } catch { /* storage full: ignore */ }
}
