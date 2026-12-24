/** What was typed into the add form and not saved yet. It stays on this device, and only for a while. */
export interface Draft { values: Record<string, string>; requestId: string }

const KEY = 'pinned-draft';
const KEEP_MS = 14 * 24 * 60 * 60 * 1000;

export function readDraft(now = Date.now()): Draft | null {
  try {
    const { at, values, requestId } = JSON.parse(localStorage.getItem(KEY) ?? 'null') ?? {};
    if (typeof requestId !== 'string' || !values || typeof values !== 'object' || !(now - at < KEEP_MS)) return null;
    return { requestId, values: Object.fromEntries(Object.entries(values).filter((e): e is [string, string] => typeof e[1] === 'string')) };
  } catch {
    return null; // storage can be blocked, and what is in it can be broken
  }
}
export function keepDraft(draft: Draft, now = Date.now()) {
  try { localStorage.setItem(KEY, JSON.stringify({ ...draft, at: now })); } catch { /* the form still works */ }
}
export function dropDraft() {
  try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ }
}
