import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isAllowed, saveName, sendCode, verifyCode } from '@/lib/server/auth';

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
    expect(updateUser).toHaveBeenCalledWith({ data: { name: 'Asha Rao' } });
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
      email: 'me@example.com', options: { shouldCreateUser: false },
    });
  });

  it('checks a six digit code for the allowed address only', async () => {
    expect(await verifyCode(client, 'you@example.com', '123456')).toMatchObject({ ok: false });
    expect(await verifyCode(client, 'me@example.com', '12')).toMatchObject({ ok: false });
    expect(calls.verifyOtp).not.toHaveBeenCalled();
    expect(await verifyCode(client, 'me@example.com', '123456')).toEqual({ ok: true });
  });
});
