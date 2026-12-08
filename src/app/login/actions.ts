'use server';

import { redirect } from 'next/navigation';
import { sendCode, verifyCode } from '@/lib/server/auth';
import { isPractice } from '@/lib/server/practice';
import { userClient } from '@/lib/server/supabase';

export async function requestCode(email: string) {
  if (isPractice()) return { ok: true, message: 'Practice mode: enter any six digits.' };
  return sendCode(await userClient(), String(email));
}

export async function confirmCode(email: string, code: string) {
  if (isPractice()) redirect('/');
  const result = await verifyCode(await userClient(), String(email), String(code));
  if (result.ok) redirect('/');
  return result;
}

export async function signOut() {
  if (isPractice()) redirect('/login');
  await (await userClient()).auth.signOut();
  redirect('/login');
}
