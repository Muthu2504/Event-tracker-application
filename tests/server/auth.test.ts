import { beforeEach, describe, expect, it, vi } from 'vitest';
import { finishGoogle, googleUrl, isAllowed, nameOf, openToAll, reasonFor, safeNext, saveName, sendCode, verifyCode } from '@/lib/server/auth';

const calls = {
  signInWithOtp: vi.fn(async () => ({ error: null })),
  verifyOtp: vi.fn(async () => ({ error: null })),
};
const client = { auth: calls } as never;

beforeEach(() => {
  vi.stubEnv('ALLOWED_EMAIL', 'me@example.com');
  calls.signInWithOtp.mockClear();
  calls.verifyOtp.mockClear();
});

describe('your name', () => {
  it('is kept on the account, tidied, and never left empty', async () => {
    const updateUser = vi.fn(async () => ({ error: null }));
    const account = { auth: { updateUser } } as never;
    expect(await saveName(account, '  Asha   Rao ')).toMatchObject({ ok: true });
    expect(updateUser).toHaveBeenCalledWith({ data: { display_name: 'Asha Rao' } });
    expect(await saveName(account, '   ')).toMatchObject({ ok: false });
    expect(await saveName(account, 'x'.repeat(81))).toMatchObject({ ok: false });
    expect(updateUser).toHaveBeenCalledOnce();
  });
});

describe('sign-in', () => {
  it('allows only the configured address, ignoring case and spaces', () => {
    expect(isAllowed('  ME@Example.com ')).toBe(true);
    expect(isAllowed('you@example.com')).toBe(false);
    vi.stubEnv('ALLOWED_EMAIL', '');
    expect(isAllowed('')).toBe(false);
  });

  it('never asks Supabase about another address, and answers the same', async () => {
    const stranger = await sendCode(client, 'you@example.com');
    expect(calls.signInWithOtp).not.toHaveBeenCalled();
    expect(await sendCode(client, 'me@example.com')).toEqual(stranger);
    expect(calls.signInWithOtp).toHaveBeenCalledWith({
      email: 'me@example.com', options: { shouldCreateUser: true },
    });
  });

  it('checks a six digit code for the allowed address only', async () => {
    expect(await verifyCode(client, 'you@example.com', '123456')).toMatchObject({ ok: false });
    expect(await verifyCode(client, 'me@example.com', '12')).toMatchObject({ ok: false });
    expect(calls.verifyOtp).not.toHaveBeenCalled();
    expect(await verifyCode(client, 'me@example.com', '123456')).toEqual({ ok: true });
  });
});

describe('who can log in', () => {
  it('is one address, a few, or anyone', () => {
    expect(openToAll()).toBe(false);
    vi.stubEnv('ALLOWED_EMAIL', 'me@example.com, You@example.com');
    expect([isAllowed('you@example.com'), isAllowed('she@example.com')]).toEqual([true, false]);
    vi.stubEnv('ALLOWED_EMAIL', '*');
    expect([openToAll(), isAllowed('she@example.com'), isAllowed('')]).toEqual([true, true, false]);
  });
});

describe('where to go after logging in', () => {
  it.each([['/events?view=list', '/events?view=list'], ['/activity', '/activity']])('keeps %s', (from, to) => expect(safeNext(from)).toBe(to));
  it.each(['https://evil.test', '//evil.test', '/\\evil.test', '/x/..//evil.test', '/\t/evil.test', 'javascript:alert(1)', '/login', '/auth/callback', '/api/feed/x', undefined, ['/events']])(
    'goes Home instead of %s', (from) => expect(safeNext(from)).toBe('/'));
});

describe('what a failed code says', () => {
  const failing = (error: object) => ({ auth: { signInWithOtp: async () => ({ error }), verifyOtp: async () => ({ error }) } }) as never;
  it('tells a typing mistake, too many tries and a broken mail service apart', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await sendCode(client, 'me@example')).message).toMatch(/Check the email address/);
    expect((await sendCode(failing({ code: 'over_email_send_rate_limit' }), 'me@example.com')).message).toMatch(/Wait a minute/);
    expect((await sendCode(failing({ code: 'unexpected_failure' }), 'me@example.com')).message).toMatch(/Couldn’t send/);
    expect((await verifyCode(failing({ code: 'otp_expired' }), 'me@example.com', '123456')).message).toMatch(/wrong or has expired/);
    expect((await verifyCode(failing({ status: 429 }), 'me@example.com', '123456')).message).toMatch(/Too many tries/);
  });
});

describe('Google', () => {
  const google = (email: string, error: object | null = null) => {
    const signOut = vi.fn(async () => ({ error: null }));
    return { signOut, client: { auth: { signOut, exchangeCodeForSession: async () => ({ data: { user: { email } }, error }) } } as never };
  };
  const back = (query: string) => new URLSearchParams(query);

  it('opens with our own return address', async () => {
    const signInWithOAuth = vi.fn(async () => ({ data: { url: 'https://accounts.test/x' }, error: null }));
    expect(await googleUrl({ auth: { signInWithOAuth } } as never, 'https://app.test')).toEqual({ ok: true, url: 'https://accounts.test/x' });
    expect(signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({ provider: 'google', options: expect.objectContaining({ redirectTo: 'https://app.test/auth/callback' }) }));
  });

  it('lets an allowed account in, and logs any other out again', async () => {
    expect(await finishGoogle(google('me@example.com').client, back('code=1'))).toBeNull();
    const other = google('you@example.com');
    expect(await finishGoogle(other.client, back('code=1'))).toBe('not-allowed');
    expect(other.signOut).toHaveBeenCalledOnce();
  });

  it('gives the reason when it did not finish', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await finishGoogle(client, back('error=access_denied'))).toBe('google-cancelled');
    expect(await finishGoogle(client, back('error=access_denied&error_code=signup_disabled'))).toBe('not-allowed');
    expect(await finishGoogle(client, back(''))).toBe('google-failed');
    expect(await finishGoogle(google('me@example.com', { code: 'bad_code_verifier' }).client, back('code=1'))).toBe('google-failed');
  });

  it('shows only reasons we wrote ourselves', () => {
    expect(reasonFor('google-failed')).toMatchObject({ bad: true });
    for (const raw of ['constructor', '<b>hi</b>', undefined, ['out']]) expect(reasonFor(raw)).toBeNull();
  });

  it('uses the name you chose over the one from Google', () => {
    expect(nameOf({ display_name: 'Asha', full_name: 'Asha Rao' })).toBe('Asha');
    expect(nameOf({ full_name: 'Asha Rao' })).toBe('Asha Rao');
    expect(nameOf({ name: 5 })).toBeNull();
  });
});
