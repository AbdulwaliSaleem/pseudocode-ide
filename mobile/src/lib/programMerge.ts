/**
 * Merging the programs on the phone with the copy backed up to the account (Supabase `user_programs`).
 * Pure functions, tested in scripts/test-editor.js.
 *
 * - Programs are matched by id; the newer `updatedAt` wins.
 * - A deleted program leaves a "tombstone" (id → time deleted), so it isn't brought back by the other copy.
 *   A tombstone only wins if the program wasn't changed after it was deleted.
 * - Files (the virtual disk): the union of both, the phone's copy wins on a clash.
 */
export type SyncedProgram = { id: string; updatedAt: number; [k: string]: unknown };
export type Backup<P extends SyncedProgram = SyncedProgram> = {
  v: 1;
  programs: P[];
  deleted: Record<string, number>;
  files: Record<string, string>;
};

/** Tombstones older than this are dropped, so the list doesn't grow forever. */
export const TOMBSTONE_DAYS = 90;

export function mergeBackups<P extends SyncedProgram>(local: Backup<P>, remote: Partial<Backup<P>> | null | undefined, now = 0): Backup<P> {
  const deleted: Record<string, number> = { ...(remote?.deleted ?? {}) };
  for (const [id, t] of Object.entries(local.deleted)) deleted[id] = Math.max(deleted[id] ?? 0, t);
  if (now) for (const [id, t] of Object.entries(deleted)) if (now - t > TOMBSTONE_DAYS * 864e5) delete deleted[id];

  const byId = new Map<string, P>();
  const order: string[] = [];
  const add = (p: P) => {
    if (!p || typeof p.id !== 'string') return;
    const had = byId.get(p.id);
    if (!had) order.push(p.id);
    if (!had || (p.updatedAt || 0) > (had.updatedAt || 0)) byId.set(p.id, p);
  };
  local.programs.forEach(add);
  (Array.isArray(remote?.programs) ? remote!.programs : []).forEach(add);

  const programs = order.map((id) => byId.get(id)!).filter((p) => !(deleted[p.id] && deleted[p.id] >= (p.updatedAt || 0)));
  // A program that came back to life (edited after it was deleted elsewhere) loses its tombstone.
  for (const p of programs) delete deleted[p.id];

  return { v: 1, programs, deleted, files: { ...(remote?.files ?? {}), ...local.files } };
}

/** True when the two lists hold the same programs at the same versions (so nothing needs saving). */
export function sameBackup(a: Backup, b: Backup): boolean {
  if (a.programs.length !== b.programs.length) return false;
  const m = new Map(a.programs.map((p) => [p.id, p.updatedAt]));
  if (b.programs.some((p) => m.get(p.id) !== p.updatedAt)) return false;
  return JSON.stringify(a.files) === JSON.stringify(b.files) && JSON.stringify(a.deleted) === JSON.stringify(b.deleted);
}
