import { clockText, dayText } from '@/lib/domain/journey';
import { applies, DEFAULT_SETTINGS, deadlineOf } from '@/lib/domain/reminders';
import type { EventRecord, ReminderKind } from '@/lib/domain/types';
import { setStatus } from './events';
import type { AdminStore, Store } from './store';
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

const KIND_TEXT: Record<ReminderKind, [ahead: string, passed: string]> = {
  registration: ['Registration closes', 'Registration closed'],
  submission: ['Submission is due', 'Submission was due'],
  event_start: ['Starts', 'Started'],
};
/** "Registration closes Sat 23 Jan at 6 PM", on the person's own calendar. */
async function whenText(kind: ReminderKind, event: EventRecord, store: Store, now: Date): Promise<string> {
  const value = kind === 'registration' ? event.registrationClose : kind === 'submission' ? event.submissionDeadline : event.eventStart;
  const at = deadlineOf(kind, event);
  if (!value || !at) return '';
  const timed = value.length > 10;
  const tz = timed ? ((await store.getSettings()) ?? DEFAULT_SETTINGS).timezone : event.timezone;
  return `${KIND_TEXT[kind][at > now ? 0 : 1]} ${dayText(at, tz, now)}${timed ? ` at ${clockText(at, tz)}` : ''}`;
}

/** Why "Remind me tomorrow" cannot be done, if it cannot. */
function cannotRemind({ reminder, event }: NonNullable<Awaited<ReturnType<typeof resolve>>>, now: Date): string | undefined {
  if (!applies(reminder.kind, event)) return 'This reminder is no longer needed, or it’s switched off for this event.';
  if (deadlineOf(reminder.kind, event)?.getTime() !== reminder.deadlineAt.getTime()) {
    return 'The date has changed since this email. Your reminders are already updated.';
  }
  if (now.getTime() + DAY >= reminder.deadlineAt.getTime()) return 'Tomorrow would be too late, so we can’t remind you again.';
  return undefined;
}

/** For the confirmation page. Reads only: mail scanners open links on their own. */
export async function describeAction(admin: AdminStore, token: string, secret: string, now: Date) {
  const found = await resolve(admin, token, secret, now);
  if (!found) return null;
  const { action, reminder, store, event } = found;
  const cannot = action === 'snooze' ? cannotRemind(found, now) : undefined;
  return {
    action,
    title: event.title,
    when: await whenText(reminder.kind, event, store, now),
    does: cannot ?? (action === 'snooze' ? 'We’ll email you again this time tomorrow.' : 'We’ll stop emailing you about registering.'),
    possible: !cannot,
  };
}

export async function applyAction(
  admin: AdminStore, token: string, secret: string, now: Date,
): Promise<{ ok: boolean; message: string }> {
  const found = await resolve(admin, token, secret, now);
  if (!found) return expired;
  const { action, reminder, store, event } = found;

  if (action === 'registered') {
    if (event.status !== 'attended') await setStatus(store, event.id, 'registered', now);
    return { ok: true, message: 'Done. We won’t email you about registering again.' };
  }

  const cannot = cannotRemind(found, now);
  if (cannot) return { ok: false, message: cannot };
  const remindAt = new Date(now.getTime() + DAY);
  const snoozed = { ok: true, message: 'Done. We’ll remind you again tomorrow.' };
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
