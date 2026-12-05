/**
 * Undo/redo history for one program. Phone keyboards have no undo, so the editor keeps its own.
 *
 * - Typing within GROUP_MS of the last change is merged into one step (undo removes a word, not a letter).
 * - Inserts from the key row, Format and example loads are always their own step (`force`).
 * - At most LIMIT steps are kept.
 * Pure class, no React: tested by scripts/test-editor.js.
 */
export const GROUP_MS = 800;
export const LIMIT = 200;

export class History {
  private stack: string[];
  private index = 0;
  private lastAt = 0;

  constructor(initial: string) { this.stack = [initial]; }

  get current() { return this.stack[this.index]; }
  get canUndo() { return this.index > 0; }
  get canRedo() { return this.index < this.stack.length - 1; }

  /** Records a new version of the code. */
  record(code: string, now = Date.now(), force = false) {
    if (code === this.current) return;
    this.stack.length = this.index + 1; // a new edit drops the redo branch
    const merge = !force && this.index > 0 && now - this.lastAt < GROUP_MS;
    if (merge) this.stack[this.index] = code;
    else { this.stack.push(code); this.index++; }
    this.lastAt = force ? 0 : now;
    if (this.stack.length > LIMIT) { this.stack.shift(); this.index--; }
  }

  undo(): string | null {
    if (!this.canUndo) return null;
    this.index--; this.lastAt = 0;
    return this.current;
  }

  redo(): string | null {
    if (!this.canRedo) return null;
    this.index++; this.lastAt = 0;
    return this.current;
  }
}
