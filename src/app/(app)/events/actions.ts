'use server';

import { revalidatePath } from 'next/cache';
import type { ReminderKind, Status } from '@/lib/domain/types';
import { getWarning } from '@/lib/server/dispatch';
import * as events from '@/lib/server/events';
import type { Store } from '@/lib/server/store';
import { currentStore } from '@/lib/server/supabase';

async function change(run: (store: Store) => Promise<events.Result>) {
  const result = await run(await currentStore());
  revalidatePath('/'); // the event can be saved even when planning its reminders failed
  return result;
}

export async function createEvent(input: unknown, options: { requestId: string; allowDuplicate?: boolean }) {
  return change((store) => events.createEvent(store, input, options, new Date()));
}
export async function updateEvent(id: string, input: unknown) {
  return change((store) => events.updateEvent(store, id, input, new Date()));
}
export async function setStatus(id: string, status: Status) {
  return change((store) => events.setStatus(store, id, status, new Date()));
}
export async function setReminderEnabled(id: string, kind: ReminderKind, on: boolean) {
  return change((store) => events.setReminderEnabled(store, id, kind, on === true, new Date()));
}
export async function deleteEvent(id: string) {
  return change((store) => events.deleteEvent(store, id, new Date()));
}
export async function restoreEvent(id: string) {
  return change((store) => events.restoreEvent(store, id, new Date()));
}

export async function listEvents() {
  return (await currentStore()).listEvents();
}
export async function listReminders(eventId: string) {
  return (await currentStore()).listReminders(eventId);
}
export async function loadWarning() {
  return getWarning(await currentStore(), new Date());
}
export async function dismissWarning(reminderIds: string[]) {
  await (await currentStore()).acknowledgeReminders(reminderIds, new Date());
  revalidatePath('/');
}
