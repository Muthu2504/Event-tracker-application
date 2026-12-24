import type { SupabaseClient } from '@supabase/supabase-js';

type Outcome = { ok: boolean; message?: string };

const clean = (email: string) => email.trim().toLowerCase();

export function isAllowed(email: string): boolean {
  const allowed = clean(process.env.ALLOWED_EMAIL ?? '');
  return allowed !== '' && clean(email) === allowed;
}

export async function sendCode(client: SupabaseClient, email: string): Promise<Outcome> {
  const sent: Outcome = { ok: true, message: 'If that address can sign in, a code is on its way.' };
  if (!isAllowed(email)) return sent; // same answer, so the allowed address cannot be guessed
  const { error } = await client.auth.signInWithOtp({ email: clean(email), options: { shouldCreateUser: false } });
  return error ? { ok: false, message: "Couldn't send the code. Wait a minute and try again." } : sent;
}

/** Shown in the account menu only. Kept on the account itself. */
export async function saveName(client: SupabaseClient, raw: string): Promise<Outcome> {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (!name) return { ok: false, message: 'Your name can’t be empty.' };
  if (name.length > 80) return { ok: false, message: 'Use 80 characters at most.' };
  const { error } = await client.auth.updateUser({ data: { name } });
  return error ? { ok: false, message: 'Couldn’t save your name. Try again.' } : { ok: true, message: 'Name saved.' };
}

export async function verifyCode(client: SupabaseClient, email: string, code: string): Promise<Outcome> {
  const wrong: Outcome = { ok: false, message: 'That code is wrong or has expired. Try again or send a new one.' };
  if (!isAllowed(email) || !/^\d{6}$/.test(code)) return wrong;
  const { error } = await client.auth.verifyOtp({ email: clean(email), token: code, type: 'email' });
  return error ? wrong : { ok: true };
}
