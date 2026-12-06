/** When to remind about a class task due at `due` (ms): a day before, else an hour before, else never (null). */
export function remindAt(due: number, now: number): number | null {
  if (due - 24 * 36e5 > now + 6e4) return due - 24 * 36e5;
  if (due - 36e5 > now + 6e4) return due - 36e5;
  return null;
}
