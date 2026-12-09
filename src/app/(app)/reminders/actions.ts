'use server';

import { revalidatePath } from 'next/cache';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import * as events from '@/lib/server/events';
import * as reminders from '@/lib/server/reminders';
import * as settings from '@/lib/server/settings';
import { currentStore } from '@/lib/server/supabase';

export async function setReminderOn(id: string, on: boolean) {
  const result = await reminders.setReminderOn(await currentStore(), String(id), on === true, new Date());
  revalidatePath('/', 'layout');
  return result;
}

/** Emails for one date of one event, on or off. */
export async function setDeadlineReminders(eventId: string, kind: string, on: boolean) {
  const result = await events.setReminderEnabled(await currentStore(), String(eventId), kind, on === true, new Date());
  revalidatePath('/', 'layout');
  return result;
}

export async function snoozeReminder(id: string) {
  const result = await reminders.snoozeReminder(await currentStore(), String(id), new Date());
  revalidatePath('/', 'layout');
  return result;
}

export async function addReminder(eventId: string, input: unknown) {
  const result = await reminders.addReminder(await currentStore(), String(eventId), input, new Date());
  revalidatePath('/', 'layout');
  return result;
}

/** Days and time of day. The timezone is changed in Settings and kept as it is here. */
export async function saveTiming(input: unknown) {
  const store = await currentStore();
  const current = (await store.getSettings())?.timezone ?? DEFAULT_SETTINGS.timezone;
  const result = await settings.updateSettings(store, { ...(input as object), timezone: current }, new Date());
  if (result.ok) revalidatePath('/', 'layout');
  return result;
}
