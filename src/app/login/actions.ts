'use server';

import { redirect } from 'next/navigation';
import { sendCode, verifyCode } from '@/lib/server/auth';
import { userClient } from '@/lib/server/supabase';

export async function requestCode(email: string) {
  return sendCode(await userClient(), String(email));
}

export async function confirmCode(email: string, code: string) {
  const result = await verifyCode(await userClient(), String(email), String(code));
  if (result.ok) redirect('/');
  return result;
}

export async function signOut() {
  await (await userClient()).auth.signOut();
  redirect('/login');
}
