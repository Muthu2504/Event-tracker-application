import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '@/app/auth/callback/route';
import { config, proxy } from '@/proxy';

const auth = vi.hoisted(() => ({
  user: null as { email: string } | null,
  getUser: vi.fn(async () => ({ data: { user: auth.user } })),
  exchangeCodeForSession: vi.fn(async () => ({ data: { user: auth.user }, error: null as null | { code: string } })),
  signOut: vi.fn(async () => ({ error: null })),
}));
vi.mock('@supabase/ssr', () => ({ createServerClient: () => ({ auth }) }));
vi.mock('next/headers', () => ({ cookies: async () => ({ getAll: () => [], set: () => {} }) }));

const ask = (path: string, init: { method?: string; headers?: Record<string, string> } = {}) => new NextRequest(`https://app.test${path}`, init);
const where = (r: Response) => r.headers.get('location');

beforeEach(() => {
  auth.user = null;
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.test');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'key');
  vi.stubEnv('ALLOWED_EMAIL', 'me@example.com');
  vi.stubEnv('APP_URL', 'https://app.test/');
  vi.stubEnv('NODE_ENV', 'production');
});

describe('opening a page', () => {
  it('goes to log in and remembers where you were going', async () => {
    expect(where(await proxy(ask('/events?view=list')))).toBe('https://app.test/login?next=%2Fevents%3Fview%3Dlist');
    expect(where(await proxy(ask('/')))).toBe('https://app.test/login');
  });
  it('says so when the login ended', async () => {
    expect(where(await proxy(ask('/', { headers: { cookie: 'sb-db-auth-token.0=old' } })))).toBe('https://app.test/login?why=ended');
  });
  it('lets the right person through, and nobody else', async () => {
    auth.user = { email: 'me@example.com' };
    expect(where(await proxy(ask('/activity')))).toBeNull();
    auth.user = { email: 'you@example.com' };
    expect(where(await proxy(ask('/activity')))).toContain('/login');
  });
  it('leaves an action to check for itself', async () => {
    expect(where(await proxy(ask('/', { method: 'POST', headers: { 'next-action': 'x' } })))).toBeNull();
  });
  it('is not needed for logging in, or for the way back from Google', () => {
    const covers = (path: string) => new RegExp(`^${config.matcher[0]}$`).test(path);
    expect(['/login', '/auth/callback', '/a/x', '/api/cron/dispatch'].map(covers)).toEqual([false, false, false, false]);
    expect(['/', '/activity', '/settings', '/events/1'].map(covers)).toEqual([true, true, true, true]);
  });
  it('shows a proper page while nothing is set up', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    const response = await proxy(ask('/'));
    expect(response.status).toBe(503);
    expect(await response.text()).toContain('Pinned isn’t ready yet');
  });
});

describe('coming back from Google', () => {
  it('goes where you were going, on our own address whatever the request claims', async () => {
    auth.user = { email: 'me@example.com' };
    const response = await GET(ask('/auth/callback?code=1', { headers: { cookie: 'pinned_next=%2Factivity', host: 'evil.test' } }));
    expect(where(response)).toBe('https://app.test/activity');
    expect(response.headers.get('cache-control')).toContain('no-store');
  });
  it('never follows a return address to another site', async () => {
    auth.user = { email: 'me@example.com' };
    expect(where(await GET(ask('/auth/callback?code=1', { headers: { cookie: 'pinned_next=%2F%2Fevil.test' } })))).toBe('https://app.test/');
  });
  it('goes back to log in with the reason', async () => {
    expect(where(await GET(ask('/auth/callback?error=access_denied')))).toBe('https://app.test/login?why=google-cancelled');
    auth.user = { email: 'you@example.com' };
    expect(where(await GET(ask('/auth/callback?code=1')))).toBe('https://app.test/login?why=not-allowed');
    expect(auth.signOut).toHaveBeenCalled();
  });
});
