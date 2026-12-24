'use server';

import { revalidatePath } from 'next/cache';
import * as reminders from '@/lib/server/reminders';
import { currentStore } from '@/lib/server/supabase';

export async function setReminderOn(id: string, on: boolean) {
  const result = await reminders.setReminderOn(await currentStore(), String(id), on === true, new Date());
  revalidatePath('/', 'layout');
  return result;
}

export async function addReminder(eventId: string, input: unknown) {
  const result = await reminders.addReminder(await currentStore(), String(eventId), input, new Date());
  revalidatePath('/', 'layout');
  return result;
}
