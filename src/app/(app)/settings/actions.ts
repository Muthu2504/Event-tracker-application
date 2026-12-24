'use server';

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { saveName as keepName } from '@/lib/server/auth';
import { buildTestEmail } from '@/lib/server/email';
import { env } from '@/lib/server/env';
import { isPractice } from '@/lib/server/practice';
import { resendSend } from '@/lib/server/resend';
import * as settings from '@/lib/server/settings';
import { currentStore, requireUser, userClient } from '@/lib/server/supabase';

export async function loadSettings(browserTimezone: string) {
  return settings.ensureSettings(await currentStore(), String(browserTimezone));
}

export async function updateSettings(input: unknown) {
  const result = await settings.updateSettings(await currentStore(), input, new Date());
  if (result.ok) revalidatePath('/', 'layout');
  return result;
}

export async function setEmailsOn(on: boolean) {
  const result = await settings.setEmailsOn(await currentStore(), on === true, new Date());
  revalidatePath('/', 'layout');
  return result;
}

export async function saveName(name: string) {
  await requireUser();
  if (isPractice()) return { ok: false, message: 'Practice mode has no account to save a name on.' };
  const result = await keepName(await userClient(), String(name));
  if (result.ok) revalidatePath('/', 'layout');
  return result;
}

/** One email to the person's own address, to prove that reminders arrive. */
export async function sendTestEmail() {
  const { email } = await requireUser();
  if (isPractice()) return { ok: false, message: 'Practice mode doesn’t send emails.' };
  try {
    // At most one a minute: the same key within a minute is one email.
    await resendSend()(buildTestEmail(`${env('APP_URL').replace(/\/+$/, '')}/settings`), `test-${createHash('sha256').update(email).digest('hex').slice(0, 16)}-${Math.floor(Date.now() / 60_000)}`, email);
    return { ok: true, message: 'Test sent. It should arrive within a minute.' };
  } catch (error) {
    console.error('Could not send the test email:', error);
    return { ok: false, message: 'The test didn’t send. Try again in a minute.' };
  }
}

export async function regenerateFeedToken() {
  const token = await settings.regenerateFeedToken(await currentStore());
  revalidatePath('/settings');
  return token;
}
