import { describe, expect, it } from 'vitest';
import manifest from '@/app/manifest';
import { GET, POST } from '@/app/share/route';
import { config } from '@/proxy';
import { handOver, joinShared } from '@/lib/shared-text';

const share = (fields: Record<string, string>, headers = {}) => {
  const body = new FormData();
  for (const [k, v] of Object.entries(fields)) body.set(k, v);
  return POST(new Request('https://pinned.example/share', { method: 'POST', body, headers }));
};

describe('sharing to Pinned', () => {
  it('joins what phones send, without repeating the link', () => {
    expect(joinShared({ title: 'Type Jam', text: 'Type Jam on 3 May https://a.example/x', url: 'https://a.example/x' })).toBe('Type Jam on 3 May https://a.example/x');
    expect(joinShared({ title: 'Type Jam', text: null, url: 'https://a.example/x' })).toBe('Type Jam\nhttps://a.example/x');
    expect(joinShared({})).toBe('');
  });

  it('hands the text to the browser and never to the address or a cache', async () => {
    const response = await share({ text: 'Type Jam, 3 May 2027' });
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('location')).toBeNull();
    expect(await response.text()).toContain('"Type Jam, 3 May 2027"');
  });

  it('cannot be used to run code, or by another website', async () => {
    expect(handOver('</script><script>alert(1)</script>').match(/<\/?script/g)).toHaveLength(2); // only its own
    expect((await share({ text: 'x' }, { 'sec-fetch-site': 'cross-site' })).status).toBe(303);
    expect((await share({})).headers.get('location')).toBe('/');
    expect(GET().status).toBe(303);
  });

  it('can be installed, and is open to someone who is not logged in', () => {
    const { share_target: target, icons } = manifest();
    expect(target).toMatchObject({ action: '/share', method: 'POST' });
    expect(icons!.map((i) => i.sizes)).toEqual(['192x192', '512x512', '512x512']);
    const guarded = new RegExp(`^${config.matcher[0]}$`);
    for (const path of ['/share', '/privacy', '/manifest.webmanifest', '/icons/192.png', '/apple-icon.png', '/login']) expect(guarded.test(path), path).toBe(false);
    for (const path of ['/', '/events', '/settings', '/shared-things', '/activity']) expect(guarded.test(path), path).toBe(true);
  });
});
