import { describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/cron/dispatch/route';
import { GET } from '@/app/api/feed/[token]/route';

const call = (authorization?: string) =>
  POST(new Request('https://app/api/cron/dispatch', {
    method: 'POST',
    headers: authorization ? { authorization } : {},
  }));

describe('timer endpoint', () => {
  it('refuses callers without the secret', async () => {
    vi.stubEnv('CRON_SECRET', 'right');
    expect((await call()).status).toBe(401);
    expect((await call('Bearer wrong')).status).toBe(401);
  });
  it('stays closed when no secret is configured', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await call('Bearer ')).status).toBe(401);
  });
});

describe('feed endpoint', () => {
  it('returns 404 for a malformed token without looking it up', async () => {
    const response = await GET(new Request('https://app/api/feed/x'), {
      params: Promise.resolve({ token: 'x' }),
    });
    expect(response.status).toBe(404);
  });
});
