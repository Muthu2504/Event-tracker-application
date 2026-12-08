'use server';

import { revalidatePath } from 'next/cache';
import * as settings from '@/lib/server/settings';
import { currentStore } from '@/lib/server/supabase';

export async function loadSettings(browserTimezone: string) {
  return settings.ensureSettings(await currentStore(), String(browserTimezone));
}

export async function updateSettings(input: unknown) {
  const result = await settings.updateSettings(await currentStore(), input, new Date());
  if (result.ok) revalidatePath('/', 'layout');
  return result;
}

export async function regenerateFeedToken() {
  const token = await settings.regenerateFeedToken(await currentStore());
  revalidatePath('/settings');
  return token;
}
