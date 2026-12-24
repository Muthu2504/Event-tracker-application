import type { SupabaseClient } from '@supabase/supabase-js';

export type Outcome = { ok: boolean; message?: string };

const clean = (email: string) => email.trim().toLowerCase();

/** `*` lets anyone sign up. Otherwise only the addresses listed, and nobody when it is empty. */
const allowed = () => (process.env.ALLOWED_EMAIL ?? '').split(',').map(clean).filter(Boolean);
export const openToAll = () => allowed().includes('*');
export function isAllowed(email: string): boolean {
  return clean(email) !== '' && (openToAll() || allowed().includes(clean(email)));
}

/** Where to go after logging in: a page of ours, or Home. Never another site. */
export function safeNext(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.startsWith('/') || raw.length > 500) return '/';
  try {
    const url = new URL(raw, 'http://pinned.invalid');
    if (url.host !== 'pinned.invalid' || /^\/(?:\/|login|auth(?:\/|$)|api(?:\/|$))/.test(url.pathname)) return '/';
    return url.pathname + url.search;
  } catch {
    return '/';
  }
}

interface AuthProblem { code?: string; status?: number }
const TOO_MANY = new Set(['over_email_send_rate_limit', 'over_request_rate_limit']);
const tooMany = (e: AuthProblem) => TOO_MANY.has(e.code ?? '') || e.status === 429;

export async function sendCode(client: SupabaseClient, email: string): Promise<Outcome> {
  const to = clean(email);
  const badAddress: Outcome = { ok: false, message: 'Check the email address. Something in it isn’t right.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(to) || to.length > 254) return badAddress;
  if (!isAllowed(to)) return { ok: true }; // same answer, so the allowed address cannot be guessed
  const { error } = await client.auth.signInWithOtp({ email: to, options: { shouldCreateUser: true } });
  if (!error) return { ok: true };
  if (tooMany(error)) return { ok: false, message: 'That’s a lot of codes. Wait a minute, then try again.' };
  if (error.code === 'email_address_invalid' || error.code === 'validation_failed') return badAddress;
  console.error('Could not send a login code:', error.code ?? error.name);
  return { ok: false, message: 'Couldn’t send the code. Try again in a minute.' };
}

/** Shown in the account menu only. Kept apart from the name Google gives, so logging in cannot replace it. */
export async function saveName(client: SupabaseClient, raw: string): Promise<Outcome> {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (!name) return { ok: false, message: 'Your name can’t be empty.' };
  if (name.length > 80) return { ok: false, message: 'Use 80 characters at most.' };
  const { error } = await client.auth.updateUser({ data: { display_name: name } });
  return error ? { ok: false, message: 'Couldn’t save your name. Try again.' } : { ok: true, message: 'Name saved.' };
}

export async function verifyCode(client: SupabaseClient, email: string, code: string): Promise<Outcome> {
  const wrong: Outcome = { ok: false, message: 'That code is wrong or has expired. Check it, or get a new one.' };
  if (!isAllowed(email) || !/^\d{6}$/.test(code)) return wrong;
  const { error } = await client.auth.verifyOtp({ email: clean(email), token: code, type: 'email' });
  if (!error) return { ok: true };
  if (tooMany(error)) return { ok: false, message: 'Too many tries. Wait a few minutes, then get a new code.' };
  if (error.code === 'user_banned') return { ok: false, message: 'This account can’t log in.' };
  return wrong;
}

/** The address of Google's page. It comes back to /auth/callback. */
export async function googleUrl(client: SupabaseClient, site: string): Promise<Outcome & { url?: string }> {
  const { data, error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${site}/auth/callback`, queryParams: { prompt: 'select_account' } },
  });
  if (!error && data.url) return { ok: true, url: data.url };
  console.error('Could not start Google login:', error?.code ?? error?.name);
  return { ok: false, message: 'Couldn’t open Google. Try again, or use a code by email.' };
}

/** Finishes a login with Google. Gives the reason when it did not work, for the login page. */
export async function finishGoogle(client: SupabaseClient, params: URLSearchParams): Promise<LoginReason | null> {
  const code = params.get('code');
  if (!code) {
    if (params.get('error_code') === 'signup_disabled') return 'not-allowed';
    return params.get('error') === 'access_denied' ? 'google-cancelled' : 'google-failed';
  }
  const { data, error } = await client.auth.exchangeCodeForSession(code);
  if (error) {
    console.error('Could not finish Google login:', error.code ?? error.name);
    return 'google-failed';
  }
  if (isAllowed(data.user?.email ?? '')) return null;
  await client.auth.signOut();
  return 'not-allowed';
}

/** Why someone is on the login page, in the address as `?why=`. */
export const LOGIN_REASONS = {
  ended: { text: 'You were logged out after a while. Log in to carry on.' },
  out: { text: 'You’re logged out.' },
  deleted: { text: 'Your account and everything in it is deleted.' },
  'google-cancelled': { text: 'Google login was cancelled. Nothing has changed.' },
  'google-failed': { text: 'Google login didn’t finish. Try again, or use a code by email.', bad: true },
  'not-allowed': { text: 'That account can’t use this Pinned. Try another one.', bad: true },
} satisfies Record<string, { text: string; bad?: true }>;
export type LoginReason = keyof typeof LOGIN_REASONS;
export const reasonFor = (raw: unknown): { text: string; bad?: true } | null =>
  typeof raw === 'string' && Object.hasOwn(LOGIN_REASONS, raw) ? LOGIN_REASONS[raw as LoginReason] : null;

export function nameOf(meta: Record<string, unknown> | undefined): string | null {
  const name = [meta?.display_name, meta?.name, meta?.full_name].find((v) => typeof v === 'string' && v.trim());
  return name ? (name as string).trim().slice(0, 80) : null;
}
