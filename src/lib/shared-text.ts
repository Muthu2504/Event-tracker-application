/** Where text shared from another app waits until the add form opens. */
export const SHARED_KEY = 'pinned-shared';
const MAX = 20_000;

/** One text out of what a phone shares. Many apps repeat the link inside the text. */
export function joinShared(parts: { title?: unknown; text?: unknown; url?: unknown }): string {
  const said: string[] = [];
  for (const part of [parts.title, parts.text, parts.url]) {
    const value = typeof part === 'string' ? part.trim() : '';
    if (value && !said.some((s) => s.includes(value))) said.push(value);
  }
  return said.filter((s, i) => !said.some((other, j) => j !== i && other.includes(s))).join('\n').slice(0, MAX);
}

/** A small page that hands the text to the app in this browser. Nothing is kept on the server or put in the address. */
export function handOver(text: string): string {
  const safe = JSON.stringify(text).replace(/[<\u2028\u2029]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Opening Pinned</title>`
    + `<script>try{sessionStorage.setItem('${SHARED_KEY}',${safe})}catch(e){}location.replace('/')</script>`
    + `<p><a href="/">Open Pinned</a></p></html>`;
}

/** Takes the shared text, once. */
export function takeShared(): string | null {
  try {
    const text = sessionStorage.getItem(SHARED_KEY);
    sessionStorage.removeItem(SHARED_KEY);
    return text || null;
  } catch {
    return null;
  }
}
