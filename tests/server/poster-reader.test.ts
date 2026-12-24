import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { posterMode, readPoster } from '@/lib/server/poster-reader';

const now = new Date('2026-12-23T06:00:00Z');
const jpeg = () => new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2])], { type: 'image/jpeg' });
const reply = (content: unknown, status = 200) => vi.fn(async (..._: Parameters<typeof fetch>) => Response.json({ choices: [{ message: { content } }] }, { status }));
const good = '```json\n{"text":"Type Jam\\n10 April 2027","title":"Type Jam","start":"10 April 2027"}\n```';
const on = () => {
  vi.stubEnv('POSTER_AI_URL', 'https://ai.example.com/v1/');
  vi.stubEnv('POSTER_AI_KEY', 'test-key');
  vi.stubEnv('POSTER_AI_MODEL', 'some/model');
};
beforeEach(() => { for (const k of ['URL', 'KEY', 'MODEL']) vi.stubEnv(`POSTER_AI_${k}`, ''); vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', ''); });
afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

describe('reading a poster', () => {
  it('asks the chosen model and sends nothing about the person', async () => {
    on();
    const fetcher = reply(good);
    expect(await readPoster(jpeg(), 'person-1', { dayFirst: true, now, fetcher })).toMatchObject({ ok: true, info: { title: 'Type Jam', eventStart: '2027-04-10' } });
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe('https://ai.example.com/v1/chat/completions');
    expect(JSON.parse(init!.body as string)).toMatchObject({ model: 'some/model' });
    expect(init!.body).toContain('data:image/jpeg;base64,/9j/');
    expect(init!.body).not.toContain('person-1');
  });

  it('gives marked samples in practice mode, and is off in production without an account', async () => {
    const fetcher = reply(good);
    expect(posterMode()).toBe('sample');
    const result = await readPoster(jpeg(), 'p', { dayFirst: true, now, fetcher });
    expect(result).toMatchObject({ ok: true, sample: true, info: { title: 'Sample Poster Workshop', eventStart: '2027-01-16T10:30', registrationClose: '2027-01-09', feeAmount: '300' } });
    vi.stubEnv('NODE_ENV', 'production');
    expect(posterMode()).toBe('off');
    expect(await readPoster(jpeg(), 'p', { dayFirst: true, now, fetcher })).toEqual({ ok: false });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('needs a secure address', () => {
    on();
    vi.stubEnv('POSTER_AI_URL', 'http://ai.example.com');
    expect(posterMode()).toBe('sample');
  });

  it('turns away anything but a small JPEG before it costs anything', async () => {
    on();
    const fetcher = reply(good);
    for (const file of [null, 'text', new Blob(['<svg/>']), new Blob([new Uint8Array(1_000_001).fill(0xff)])])
      expect(await readPoster(file, 'p', { dayFirst: true, now, fetcher })).toEqual({ ok: false });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('fails quietly, and never writes the key or the answer to the log', async () => {
    on();
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    for (const fetcher of [reply('no', 500), reply('sorry, secret words'), reply(undefined), vi.fn(async () => { throw new Error('network'); })])
      expect(await readPoster(jpeg(), 'q', { dayFirst: true, now, fetcher })).toEqual({ ok: false });
    expect(log).toHaveBeenCalledTimes(4);
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/test-key|secret words/);
  });

  it('stops at the daily limit, for that person and that day', async () => {
    on();
    const fetcher = reply(good);
    const ask = (who: string, at = now) => readPoster(jpeg(), who, { dayFirst: true, now: at, fetcher });
    for (let i = 0; i < 20; i++) expect((await ask('busy')).ok).toBe(true);
    expect(await ask('busy')).toEqual({ ok: false, limit: true });
    expect(fetcher).toHaveBeenCalledTimes(20);
    expect((await ask('other')).ok).toBe(true);
    expect((await ask('busy', new Date('2026-12-24T06:00:00Z'))).ok).toBe(true);
  });
});
