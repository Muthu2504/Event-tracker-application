import { applies, deadlineOf } from '@/lib/domain/reminders';
import { setStatus } from './events';
import type { AdminStore } from './store';
import { readToken } from './tokens';

const DAY = 24 * 60 * 60 * 1000;
const expired = { ok: false, message: 'This link has expired.' };

async function resolve(admin: AdminStore, token: string, secret: string, now: Date) {
  const read = readToken(token, secret, now);
  if (!read) return null;
  const reminder = await admin.getReminder(read.reminderId);
  if (!reminder) return null;
  const store = admin.forUser(reminder.userId);
  const event = await store.getEvent(reminder.eventId);
  return event ? { action: read.action, reminder, store, event } : null;
}

/** For the confirmation page. Reads only: mail scanners open links on their own. */
export async function describeAction(admin: AdminStore, token: string, secret: string, now: Date) {
  const found = await resolve(admin, token, secret, now);
  return found && { action: found.action, title: found.event.title };
}

export async function applyAction(
  admin: AdminStore, token: string, secret: string, now: Date,
): Promise<{ ok: boolean; message: string }> {
  const found = await resolve(admin, token, secret, now);
  if (!found) return expired;
  const { action, reminder, store, event } = found;

  if (action === 'registered') {
    if (event.status !== 'attended') await setStatus(store, event.id, 'registered', now);
    return { ok: true, message: "Nice. We'll stop the deadline reminders." };
  }

  if (!applies(reminder.kind, event)) {
    return { ok: false, message: 'Nothing to snooze: this reminder is switched off for this event.' };
  }
  if (deadlineOf(reminder.kind, event)?.getTime() !== reminder.deadlineAt.getTime()) {
    return { ok: false, message: 'The date has changed since this email. Your reminders are already updated.' };
  }
  const remindAt = new Date(now.getTime() + DAY);
  if (remindAt >= reminder.deadlineAt) {
    return { ok: false, message: 'That would be after the deadline, so nothing was scheduled.' };
  }
  const snoozed = { ok: true, message: "Snoozed. We'll remind you again tomorrow." };
  const base = `${reminder.kind}:snooze:${reminder.deadlineAt.toISOString()}:${reminder.id}`;
  const earlier = (await store.listReminders(event.id)).filter((r) => r.key.startsWith(base));
  // Pressing twice adds one reminder; after that one has gone, the button works again.
  if (earlier.some((r) => r.state === 'scheduled' || r.state === 'sending')) return snoozed;
  const key = earlier.length ? `${base}:${earlier.length}` : base;
  await store.applyReminderDiff(event.id, {
    insert: [{ key, kind: reminder.kind, remindAt, deadlineAt: reminder.deadlineAt }],
    revive: [], cancel: [], reschedule: [],
  });
  return snoozed;
}
