'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { googleUrl, safeNext, sendCode, verifyCode } from '@/lib/server/auth';
import { NEXT_COOKIE, siteUrl } from '@/lib/server/site';
import { isPractice } from '@/lib/server/practice';
import { userClient } from '@/lib/server/supabase';

export async function requestCode(email: string) {
  if (isPractice()) return { ok: true };
  return sendCode(await userClient(), String(email));
}

export async function confirmCode(email: string, code: string, next: string) {
  if (isPractice()) redirect(safeNext(next));
  const result = await verifyCode(await userClient(), String(email), String(code));
  if (result.ok) redirect(safeNext(next));
  return result;
}

/** Gives the address of Google's page to open. Where to go afterwards waits in a cookie. */
export async function startGoogle(next: string) {
  if (isPractice()) return { ok: true, url: safeNext(next) };
  const result = await googleUrl(await userClient(), siteUrl((await headers()).get('host')));
  if (result.ok) {
    (await cookies()).set(NEXT_COOKIE, safeNext(next), {
      httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/auth', maxAge: 600,
    });
  }
  return result;
}

export async function signOut() {
  if (!isPractice()) await (await userClient()).auth.signOut();
  redirect('/login?why=out');
}
