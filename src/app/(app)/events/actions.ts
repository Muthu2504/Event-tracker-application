'use server';

import { revalidatePath } from 'next/cache';
import type { ReminderKind, Status } from '@/lib/domain/types';
import * as events from '@/lib/server/events';
import type { Store } from '@/lib/server/store';
import { readLink as readPage } from '@/lib/server/link-reader';
import { readPoster as readPicture } from '@/lib/server/poster-reader';
import { currentStore, requireUser } from '@/lib/server/supabase';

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
export async function savePlan(id: string, steps: unknown) {
  return change((store) => events.savePlan(store, id, steps));
}
export async function deleteEvent(id: string) {
  return change((store) => events.deleteEvent(store, id, new Date()));
}
export async function restoreEvent(id: string) {
  return change((store) => events.restoreEvent(store, id, new Date()));
}

/** Reads a pasted event link. Signed-in users only, so this is not an open page fetcher. */
export async function readLink(link: string) {
  await requireUser();
  return readPage(link);
}
/** Reads an event poster with AI. Signed-in users only, and a set number each day. */
export async function readPoster(form: FormData) {
  const user = await requireUser();
  return readPicture(form.get('picture'), user.id, { dayFirst: form.get('dayFirst') === 'yes' });
}
export async function listEvents() {
  return (await currentStore()).listEvents();
}
export async function listReminders(eventId: string) {
  return (await currentStore()).listReminders(eventId);
}
export async function dismissWarning(reminderIds: string[]) {
  await (await currentStore()).acknowledgeReminders(reminderIds, new Date());
  revalidatePath('/');
}
