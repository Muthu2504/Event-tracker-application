import { createHash } from 'node:crypto';
import { eventEndInstant } from '@/lib/domain/dates';
import { applies, DEFAULT_SETTINGS, MIN_GAP_MS } from '@/lib/domain/reminders';
import { buildReminderEmail, type Mail } from './email';
import type { AdminStore, ReminderRow, Store } from './store';
import { signToken, type EmailAction } from './tokens';

export type Send = (mail: Mail, idempotencyKey: string, to: string) => Promise<void>;

const DAY = 24 * 60 * 60 * 1000;

async function deliver(
  admin: AdminStore, r: ReminderRow, send: Send, now: Date, config: { appUrl: string; secret: string },
): Promise<'sent' | 'held'> {
  const store = admin.forUser(r.userId);
  const event = await store.getEvent(r.eventId);
  if (!event || !applies(r.kind, event)) {
    await admin.markState(r.id, 'cancelled');
    return 'held';
  }
  if (now >= r.deadlineAt) {
    await admin.markState(r.id, 'missed');
    return 'held';
  }
  const saved = await store.getSettings();
  if (saved && saved.emailsOn === false) {
    await admin.markState(r.id, 'cancelled'); // switched off in Settings; planned again when they are back on
    return 'held';
  }
  const last = await admin.lastSentAt(r.eventId);
  if (last && now.getTime() - last.getTime() < MIN_GAP_MS) {
    const next = new Date(last.getTime() + MIN_GAP_MS);
    if (next < r.deadlineAt) await admin.defer(r.id, next);
    else await admin.markState(r.id, 'cancelled');
    return 'held';
  }

  const end = eventEndInstant(event);
  // Taken from the reminder, not the clock, so a retry builds the identical email.
  const exp = end && end > now ? end.getTime() : r.remindAt.getTime() + 30 * DAY;
  const link = (action: EmailAction) => `${config.appUrl}/a/${signToken({ reminderId: r.id, action, exp }, config.secret)}`;
  const settings = saved ?? DEFAULT_SETTINGS;
  const mail = buildReminderEmail(
    event, r, settings,
    { registered: link('registered'), snooze: link('snooze'), settings: `${config.appUrl}/settings` },
    now,
  );
  // The content is part of the key: an identical retry is de-duplicated, and a changed
  // email can never be refused as a mismatch and mistaken for one already delivered.
  const digest = createHash('sha256').update(mail.subject + mail.html).digest('hex').slice(0, 16);
  const to = await admin.emailOf(r.userId);
  if (!to) throw new Error('No address to send to');
  await send(mail, `${r.id}-${digest}`, to);
  await admin.markSent(r.id, now);
  return 'sent';
}

export async function dispatchDue(
  admin: AdminStore, send: Send, now: Date, config: { appUrl: string; secret: string },
): Promise<{ sent: number; failed: number }> {
  const claimed = await admin.claimDue(now, 50);
  // Recorded only once claiming works, so a broken timer still raises the banner.
  await admin.touchTimer(now);
  try {
    await admin.purgeDeleted(new Date(now.getTime() - DAY));
  } catch (error) {
    console.error('Could not purge deleted events:', error);
  }

  const result = { sent: 0, failed: 0 };
  // One at a time, so the spacing rule sees earlier sends from this same run.
  for (const reminder of claimed) {
    try {
      if ((await deliver(admin, reminder, send, now, config)) === 'sent') result.sent += 1;
    } catch (error) {
      result.failed += 1;
      await admin.markRetry(reminder.id, (error instanceof Error ? error.message : String(error)).slice(0, 500));
    }
  }
  return result;
}

export function systemWarning(lastRun: Date | null, problems: { title: string }[], now: Date): string | null {
  if (problems.length === 1) return `A reminder for ${problems[0].title} didn't send.`;
  if (problems.length > 1) return `${problems.length} reminders didn't send.`;
  if (!lastRun || now.getTime() - lastRun.getTime() > 30 * 60 * 1000) {
    return 'Reminders are not running. The timer has not checked in for over 30 minutes.';
  }
  return null;
}

/** The Library banner for the signed-in user, with the reminder ids that Dismiss clears. */
export async function getWarning(store: Store, now: Date): Promise<{ message: string; reminderIds: string[] } | null> {
  const [settings, problems] = await Promise.all([store.getSettings(), store.listProblemReminders()]);
  const titles = await Promise.all(
    problems.map(async (r) => ({ title: (await store.getEvent(r.eventId))?.title ?? 'a deleted event' })),
  );
  const message = systemWarning(settings?.lastTimerRun ?? null, titles, now);
  return message ? { message, reminderIds: problems.map((r) => r.id) } : null;
}
