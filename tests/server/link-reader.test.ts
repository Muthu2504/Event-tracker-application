import { describe, expect, it, vi } from 'vitest';
import { isPrivateAddress, readLink, type LinkDeps } from '@/lib/server/link-reader';

const html = (body: string, type = 'text/html; charset=utf-8', status = 200, headers: Record<string, string> = {}) =>
  new Response(body, { status, headers: { 'content-type': type, ...headers } });

function deps(responses: Record<string, Response>, addresses: Record<string, string[]> = {}) {
  const fetched: string[] = [];
  const d: LinkDeps = {
    fetch: (async (input: URL | string) => {
      const key = String(input);
      if (!key.endsWith('/robots.txt') || responses[key]) fetched.push(key);
      if (key.endsWith('/robots.txt') && !responses[key]) return new Response('', { status: 404 });
      const found = responses[key];
      if (!found) throw new Error('unreachable');
      return found;
    }) as typeof fetch,
    lookup: async (host) => addresses[host] ?? ['93.184.216.34'],
  };
  return { d, fetched };
}

describe('which addresses are private', () => {
  it.each(['127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '224.0.0.1'])(
    '%s is private', (a) => expect(isPrivateAddress(a)).toBe(true));
  it.each(['93.184.216.34', '8.8.8.8', '172.32.0.1', '2606:4700::1111'])('%s is public', (a) => expect(isPrivateAddress(a)).toBe(false));
});

describe('reading a link', () => {
  it('returns what the page says', async () => {
    const { d } = deps({ 'https://ex.com/e': html('<title>Open Data Hackathon</title>') });
    expect(await readLink('https://ex.com/e', d)).toEqual({ ok: true, info: { title: 'Open Data Hackathon', type: 'hackathon' } });
  });

  it('refuses addresses inside a network, without fetching them', async () => {
    const { d, fetched } = deps({}, { 'intranet.example': ['10.0.0.5'], 'mixed.example': ['93.184.216.34', '127.0.0.1'] });
    for (const link of ['http://localhost:3000/', 'http://127.0.0.1/', 'http://[::1]/', 'http://169.254.169.254/latest', 'http://intranet.example/', 'http://mixed.example/', 'http://printer.local/', 'file:///etc/passwd', 'ftp://ex.com/', 'https://user:pw@ex.com/']) {
      expect(await readLink(link, d)).toEqual({ ok: false });
    }
    expect(fetched).toEqual([]);
  });

  it('checks every redirect again', async () => {
    const { d, fetched } = deps({
      'https://ex.com/a': html('', 'text/html', 302, { location: 'http://169.254.169.254/' }),
      'https://ex.com/b': html('', 'text/html', 301, { location: '/c' }),
      'https://ex.com/c': html('<title>Landed</title>'),
    });
    expect(await readLink('https://ex.com/a', d)).toEqual({ ok: false });
    expect(await readLink('https://ex.com/b', d)).toMatchObject({ ok: true, info: { title: 'Landed' } });
    expect(fetched).toEqual(['https://ex.com/a', 'https://ex.com/b', 'https://ex.com/c']);
  });

  it('asks the site first, and leaves a page it closes alone', async () => {
    const robots = (body: string, status = 200) => new Response(body, { status });
    const closed = deps({ 'https://ex.com/robots.txt': robots('User-agent: *\nDisallow: /e'), 'https://ex.com/e': html('<title>Jam</title>') });
    expect(await readLink('https://ex.com/e', closed.d)).toEqual({ ok: false, notAllowed: true });
    expect(closed.fetched).toEqual(['https://ex.com/robots.txt']);
    const broken = deps({ 'https://ex.com/robots.txt': robots('', 503), 'https://ex.com/e': html('<title>Jam</title>') });
    expect(await readLink('https://ex.com/e', broken.d)).toEqual({ ok: false, notAllowed: true });
    const moved = deps({
      'https://ex.com/a': html('', 'text/html', 302, { location: 'https://other.com/b' }),
      'https://other.com/robots.txt': robots('User-agent: *\nDisallow: /'), 'https://other.com/b': html('<title>Jam</title>'),
    });
    expect(await readLink('https://ex.com/a', moved.d)).toEqual({ ok: false, notAllowed: true });
    expect(moved.fetched).not.toContain('https://other.com/b');
  });

  it('gives up on redirect loops', async () => {
    const { d } = deps({ 'https://ex.com/l': html('', 'text/html', 302, { location: '/l' }) });
    expect(await readLink('https://ex.com/l', d)).toEqual({ ok: false });
  });

  it('fails quietly for errors, non-pages and pages that say nothing', async () => {
    const { d } = deps({
      'https://ex.com/404': html('nope', 'text/html', 404),
      'https://ex.com/pdf': html('%PDF', 'application/pdf'),
      'https://ex.com/empty': html('<html></html>'),
    });
    for (const path of ['404', 'pdf', 'empty', 'missing']) expect(await readLink(`https://ex.com/${path}`, d)).toEqual({ ok: false });
    expect(await readLink('not a link', d)).toEqual({ ok: false });
    expect(await readLink('https://ex.com/' + 'a'.repeat(2100), d)).toEqual({ ok: false });
  });

  it('does not read past the size cap', async () => {
    const big = '<title>Big</title>' + ' '.repeat(5_000_000);
    const cancel = vi.fn();
    const stream = new ReadableStream<Uint8Array>({
      start(c) { const bytes = new TextEncoder().encode(big); for (let i = 0; i < bytes.length; i += 100_000) c.enqueue(bytes.slice(i, i + 100_000)); },
      cancel,
    });
    const { d } = deps({ 'https://ex.com/big': new Response(stream, { headers: { 'content-type': 'text/html' } }) });
    expect(await readLink('https://ex.com/big', d)).toMatchObject({ ok: true, info: { title: 'Big' } });
    expect(cancel).toHaveBeenCalled();
  });
});
