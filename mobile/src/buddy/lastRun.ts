/**
 * The last run's error, so the buddy can talk about it. Set by the Code tab after each run; read by the Buddy
 * tab when a question is sent. Plain module state (not React state): nothing needs to re-render when it changes.
 */
export type LastError = { message: string; line?: number; programId: string } | null;
let last: LastError = null;
export const setLastError = (e: LastError) => { last = e; };
export const getLastError = (programId?: string) => (last && last.programId === programId ? last : null);
/** The last error from any program (Report a problem attaches it). */
export const peekLastError = () => last;
