import * as actions from '@/app/(app)/events/actions';
import * as reminderActions from '@/app/(app)/reminders/actions';
import type { EventActions } from '@/components/events/actions-type';
import { DEFAULT_SETTINGS, deadlineOf, isPending } from '@/lib/domain/reminders';
import { getWarning } from '@/lib/server/dispatch';
import type { ReminderRow } from '@/lib/server/store';
import type { EventRecord } from '@/lib/domain/types';
import { posterMode } from '@/lib/server/poster-reader';
import { isPractice } from '@/lib/server/practice';
import { currentStore } from '@/lib/server/supabase';

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const eventActions: Omit<EventActions, 'posters'> = {
  createEvent: actions.createEvent,
  updateEvent: actions.updateEvent,
  setStatus: actions.setStatus,
  setReminderEnabled: actions.setReminderEnabled,
  addReminder: reminderActions.addReminder,
  setReminderOn: reminderActions.setReminderOn,
  savePlan: actions.savePlan,
  deleteEvent: actions.deleteEvent,
  restoreEvent: actions.restoreEvent,
  readLink: actions.readLink,
  readPoster: actions.readPoster,
  listEvents: actions.listEvents,
  listReminders: actions.listReminders,
  dismissWarning: actions.dismissWarning,
};

/** The next email still to come for each date, by `eventId:kind`. */
export function nextEmails(events: EventRecord[], reminders: ReminderRow[], now: Date): Record<string, string> {
  const byId = new Map(events.map((e) => [e.id, e]));
  const next: Record<string, string> = {};
  for (const r of reminders) {
    const event = byId.get(r.eventId);
    if (!event || !isPending(r, now) || deadlineOf(r.kind, event)?.getTime() !== r.deadlineAt.getTime()) continue;
    const key = `${r.eventId}:${r.kind}`;
    const at = r.remindAt.toISOString();
    if (!next[key] || at < next[key]) next[key] = at;
  }
  return next;
}

/** What every screen needs: the events, the person's time zone and clock, and the actions. */
export async function loadScreen(searchParams: SearchParams) {
  const params = await searchParams;
  const store = await currentStore();
  const now = new Date();
  const practice = isPractice();
  const [events, settings, warning, reminders] = await Promise.all([
    store.listEvents(),
    store.getSettings(),
    practice ? null : getWarning(store, now),
    store.listAllReminders(),
  ]);
  const search = new URLSearchParams(
    Object.entries(params).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
  return {
    events,
    userTz: settings?.timezone ?? DEFAULT_SETTINGS.timezone,
    now: now.toISOString(),
    warning,
    practice,
    emailsOn: settings?.emailsOn ?? true,
    emails: nextEmails(events, reminders, now),
    search,
    actions: { ...eventActions, posters: posterMode() } satisfies EventActions,
  };
}
