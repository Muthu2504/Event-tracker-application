import { DateTime } from 'luxon';
import { z } from 'zod';
import { applies, deadlineOf, DEFAULT_SETTINGS, isPending } from '@/lib/domain/reminders';
import { REMINDER_KINDS, type ReminderKind } from '@/lib/domain/types';
import type { ReminderRow, Store } from './store';

const DAY = 24 * 60 * 60 * 1000;

export interface UpcomingReminder {
  id: string;
  eventId: string;
  title: string;
  kind: ReminderKind;
  remindAt: string;
  deadlineAt: string;
  on: boolean;
  /** Added or snoozed by hand, as opposed to coming from the setup. */
  own: boolean;
  /** Moved a day later from one in the setup. */
  snoozed?: boolean;
}

/** A date that is coming up and that Pinned will email about. */
export interface Deadline {
  eventId: string;
  title: string;
  kind: ReminderKind;
  deadlineAt: string;
  /** When the next email about it goes out; null when none is left. */
  emailAt: string | null;
}

export async function listDeadlines(store: Store, now: Date): Promise<Deadline[]> {
  const rows = await store.listAllReminders();
  const nextEmail = (eventId: string, kind: ReminderKind, deadline: Date) => rows
    .filter((r) => r.eventId === eventId && r.kind === kind && isPending(r, now)
      && r.deadlineAt.getTime() === deadline.getTime())
    .sort((a, b) => a.remindAt.getTime() - b.remindAt.getTime())[0]?.remindAt.toISOString() ?? null;

  return (await store.listEvents())
    .flatMap((e) => REMINDER_KINDS.flatMap((kind) => {
      const at = deadlineOf(kind, e);
      if (!at || at <= now || !applies(kind, e)) return [];
      return [{ at, deadline: { eventId: e.id, title: e.title, kind, deadlineAt: at.toISOString(), emailAt: nextEmail(e.id, kind, at) } }];
    }))
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .map((x) => x.deadline);
}

export type Outcome = { ok: boolean; message: string };

/** Keys read `kind:offset|now|custom|snooze:…`. */
const slotOf = (r: ReminderRow) => r.key.split(':')[1];
const isOwn = (r: ReminderRow) => slotOf(r) === 'custom' || slotOf(r) === 'snooze';

export async function listUpcoming(store: Store, now: Date): Promise<UpcomingReminder[]> {
  const settings = (await store.getSettings()) ?? DEFAULT_SETTINGS;
  const events = new Map((await store.listEvents()).map((e) => [e.id, e]));

  return (await store.listAllReminders())
    .filter((r) => {
      const event = events.get(r.eventId);
      if (!event || !applies(r.kind, event) || r.deadlineAt <= now) return false;
      if (deadlineOf(r.kind, event)?.getTime() !== r.deadlineAt.getTime()) return false;
      if (r.state === 'scheduled') return true;
      // One switched off stays listed so it can come back; your own is simply removed.
      return r.state === 'off' && r.remindAt > now && !isOwn(r)
        && (slotOf(r) === 'now' || settings.offsets[r.kind].includes(Number(slotOf(r))));
    })
    // A snoozed reminder is represented by the one that replaced it.
    .filter((r, _, rows) => !(r.state === 'off' && rows.some((x) => slotOf(x) === 'snooze' && x.key.includes(r.id))))
    .sort((a, b) => a.remindAt.getTime() - b.remindAt.getTime())
    .map((r) => ({
      id: r.id, eventId: r.eventId, title: events.get(r.eventId)!.title, kind: r.kind,
      remindAt: r.remindAt.toISOString(), deadlineAt: r.deadlineAt.toISOString(),
      on: r.state === 'scheduled', own: isOwn(r), snoozed: slotOf(r) === 'snooze',
    }));
}

const find = async (store: Store, id: string) => (await store.listAllReminders()).find((r) => r.id === id);
const gone: Outcome = { ok: false, message: 'That reminder is no longer there.' };

export async function setReminderOn(store: Store, id: string, on: boolean, now: Date): Promise<Outcome> {
  const reminder = await find(store, id);
  if (!reminder || (reminder.state !== 'scheduled' && reminder.state !== 'off')) return gone;
  if (on && reminder.remindAt <= now) return { ok: false, message: 'That time has already passed.' };
  await store.setReminderState(id, on ? 'scheduled' : 'off');
  return { ok: true, message: on ? 'Reminder on.' : isOwn(reminder) ? 'Reminder removed.' : 'Reminder off.' };
}

async function insert(store: Store, eventId: string, key: string, kind: ReminderKind, remindAt: Date, deadlineAt: Date) {
  const existing = (await store.listReminders(eventId)).find((r) => r.key === key);
  if (existing) {
    if (existing.state === 'off' || existing.state === 'cancelled') await store.setReminderState(existing.id, 'scheduled');
    return;
  }
  await store.applyReminderDiff(eventId, {
    insert: [{ key, kind, remindAt, deadlineAt }], revive: [], cancel: [], reschedule: [],
  });
}

export async function snoozeReminder(store: Store, id: string, now: Date): Promise<Outcome> {
  const reminder = await find(store, id);
  if (!reminder || reminder.state !== 'scheduled') return gone;
  const remindAt = new Date(Math.max(reminder.remindAt.getTime(), now.getTime()) + DAY);
  if (remindAt >= reminder.deadlineAt) {
    return { ok: false, message: 'A day later would be after the deadline.' };
  }
  const key = `${reminder.kind}:snooze:${reminder.deadlineAt.toISOString()}:${reminder.id}`;
  await store.setReminderState(id, 'off');
  await insert(store, reminder.eventId, key, reminder.kind, remindAt, reminder.deadlineAt);
  return { ok: true, message: 'Moved one day later.' };
}

const custom = z.object({
  kind: z.enum(REMINDER_KINDS),
  at: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
});

/** `at` is wall-clock time where you are. */
export async function addReminder(store: Store, eventId: string, raw: unknown, now: Date): Promise<Outcome> {
  const parsed = custom.safeParse(raw);
  const zone = ((await store.getSettings()) ?? DEFAULT_SETTINGS).timezone;
  const when = parsed.success ? DateTime.fromISO(parsed.data.at, { zone }) : null;
  if (!parsed.success || !when?.isValid) return { ok: false, message: 'Choose a date and a time.' };

  const event = await store.getEvent(eventId);
  const { kind } = parsed.data;
  const deadlineAt = event && deadlineOf(kind, event);
  if (!event || !deadlineAt || !applies(kind, event)) {
    return { ok: false, message: 'This event does not take that reminder.' };
  }
  const remindAt = when.toJSDate();
  if (remindAt <= now) return { ok: false, message: 'That time has already passed.' };
  if (remindAt >= deadlineAt) return { ok: false, message: 'That is after the deadline.' };

  await insert(store, eventId, `${kind}:custom:${deadlineAt.toISOString()}:${remindAt.toISOString()}`, kind, remindAt, deadlineAt);
  return { ok: true, message: 'Reminder added.' };
}
