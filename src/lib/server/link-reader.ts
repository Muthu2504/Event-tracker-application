import 'server-only';
import { lookup as dnsLookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import { readPageInfo, type PageInfo } from '@/lib/domain/page-info';
import { AGENT, mayRead } from '@/lib/domain/robots';
import { isHttpUrl } from '@/lib/domain/url';

export type LinkResult = { ok: true; info: PageInfo } | { ok: false; notAllowed?: true };

export interface LinkDeps {
  fetch: typeof fetch;
  lookup: (host: string) => Promise<string[]>;
}

const MAX_BYTES = 2_000_000;
const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 10_000; // for everything one link needs

const realDeps: LinkDeps = {
  fetch: (input, init) => fetch(input, init),
  lookup: async (host) => (await dnsLookup(host, { all: true, verbatim: true })).map((a) => a.address),
};

/** True for addresses that only exist inside a network: this machine, a home or office, or the cloud's own. */
export function isPrivateAddress(address: string): boolean {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return isPrivateAddress(mapped[1]);
  if (isIP(address) === 4) {
    const [a, b] = address.split('.').map(Number);
    return (
      a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0)
    );
  }
  if (isIP(address) === 6) {
    const lower = address.toLowerCase();
    return lower === '::' || lower === '::1' || /^f[cd]/.test(lower) || /^fe[89ab]/.test(lower) || lower.startsWith('ff');
  }
  return true; // not an address we understand
}

async function allowed(url: URL, deps: LinkDeps): Promise<boolean> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
  if (url.username || url.password) return false;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return false;
  const addresses = isIP(host) ? [host] : await deps.lookup(host).catch(() => []);
  return addresses.length > 0 && addresses.every((a) => !isPrivateAddress(a));
}

async function readCapped(response: Response): Promise<string> {
  const reader = response.body?.getReader();
  if (!reader) return '';
  const chunks: Uint8Array[] = [];
  let size = 0;
  while (size < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
  }
  await reader.cancel().catch(() => {});
  return new TextDecoder('utf-8').decode(Buffer.concat(chunks));
}

/** Follows redirects by hand, so every address is checked. Null when one is not public. */
async function get(start: URL, deps: LinkDeps, signal: AbortSignal, before?: (url: URL) => Promise<boolean>): Promise<{ response: Response; url: URL } | 'refused' | null> {
  let url = start;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (!(await allowed(url, deps))) return null;
    if (before && !(await before(url))) return 'refused';
    const response = await deps.fetch(url, {
      redirect: 'manual', signal,
      headers: { 'user-agent': `${AGENT}/1.0`, accept: before ? 'text/html,application/xhtml+xml' : 'text/plain' },
    });
    const location = response.headers.get('location');
    if (response.status < 300 || response.status >= 400 || !location) return { response, url };
    url = new URL(location, url);
  }
  return null;
}

/** Asks the site's robots.txt. No such file means yes; a site too broken to answer means no. */
async function siteAllows(url: URL, deps: LinkDeps, signal: AbortSignal): Promise<boolean> {
  const got = await get(new URL('/robots.txt', url), deps, signal);
  if (!got || got === 'refused') return true; // it leads nowhere public, so there are no rules to read
  if (got.response.status >= 500) return false;
  return !got.response.ok || mayRead(await readCapped(got.response), url.pathname + url.search);
}

/**
 * Fetches a public event page and reads what it says about itself.
 * Only public web addresses are fetched, and only where the site's robots.txt allows it; every redirect is checked again.
 * (A host that changes its address between the check and the fetch is not caught.)
 */
export async function readLink(link: string, deps: LinkDeps = realDeps): Promise<LinkResult> {
  if (typeof link !== 'string' || link.length > 2000 || !isHttpUrl(link)) return { ok: false };
  try {
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const got = await get(new URL(link), deps, signal, (url) => siteAllows(url, deps, signal));
    if (got === 'refused') return { ok: false, notAllowed: true };
    if (!got?.response.ok || !/html|xml/i.test(got.response.headers.get('content-type') ?? '')) return { ok: false };
    const info = readPageInfo(await readCapped(got.response), got.url.toString());
    return Object.keys(info).length ? { ok: true, info } : { ok: false };
  } catch {
    return { ok: false };
  }
}
