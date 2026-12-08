'use server';

import { applyAction } from '@/lib/server/email-actions';
import { signingSecret } from '@/lib/server/practice';
import { adminStore } from '@/lib/server/supabase';

/** No sign-in: the signed token is the permission. Runs only on a button press. */
export async function confirmEmailAction(token: string) {
  return applyAction(adminStore(), String(token), signingSecret(), new Date());
}
