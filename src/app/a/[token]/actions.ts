'use server';

import { applyAction } from '@/lib/server/email-actions';
import { env } from '@/lib/server/env';
import { adminStore } from '@/lib/server/supabase';

/** No sign-in: the signed token is the permission. Runs only on a button press. */
export async function confirmEmailAction(token: string) {
  return applyAction(adminStore(), String(token), env('ACTION_SIGNING_SECRET'), new Date());
}
