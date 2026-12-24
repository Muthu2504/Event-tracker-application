/** The name of an event deleted from its own page, for the message on Home. Kept out of the address. */
const KEY = 'pinned-deleted';

export function noteDeleted(id: string, title: string) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ id, title })); } catch { /* the message goes without it */ }
}
export function deletedTitle(id: string): string | undefined {
  try {
    const last = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
    return last?.id === id && typeof last.title === 'string' ? last.title : undefined;
  } catch {
    return undefined;
  }
}
