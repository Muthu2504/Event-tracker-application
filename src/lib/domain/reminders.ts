import { DateTime } from 'luxon';
import { toInstant } from './dates';
import { REMINDER_KINDS, type EventRecord, type ReminderKind, type Status } from './types';

export interface ReminderSettings {
  timezone: string;
  sendTime: string; // 'HH:mm'
  offsets: Record<ReminderKind, number[]>; // days before
}

export const DEFAULT_SETTINGS: ReminderSettings = {
  timezone: 'Asia/Kolkata',
  sendTime: '09:00',
  offsets: { registration: [3, 1], submission: [2], event_start: [1] },
};

export type ReminderState = 'scheduled' | 'sending' | 'sent' | 'cancelled' | 'missed' | 'off';

export interface PlannedReminder {
  key: string;
  kind: ReminderKind;
  remindAt: Date;
  deadlineAt: Date;
}
export interface ExistingReminder extends PlannedReminder {
  id: string;
  state: ReminderState;
}
export interface ReminderDiff {
  insert: PlannedReminder[];
  revive: string[];
  cancel: string[];
  reschedule: { id: string; remindAt: Date }[];
}

export const MIN_GAP_MS = 6 * 60 * 60 * 1000;

const APPLIES: Record<ReminderKind, Status[]> = {
  registration: ['saved', 'interested'],
  submission: ['saved', 'interested', 'registered'],
  event_start: ['registered'],
};

type Dated = Pick<EventRecord, 'status' | 'registrationClose' | 'submissionDeadline'>;

/** Saved with no deadline at all: the start is the only date there is to warn about. */
export const startIsAllWeKnow = (e: Dated) =>
  (e.status === 'saved' || e.status === 'interested') && !e.registrationClose && !e.submissionDeadline;

/** Whether this kind of date still matters for the event, switched off or not. */
export const matters = (kind: ReminderKind, e: Dated) =>
  APPLIES[kind].includes(e.status) || (kind === 'event_start' && startIsAllWeKnow(e));

export function applies(kind: ReminderKind, e: Dated & Pick<EventRecord, 'disabledReminders'>): boolean {
  return matters(kind, e) && !e.disabledReminders.includes(kind);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Whether an email is still to come. One that is just due has a day's grace, since the timer
 * may not have picked it up yet. Every screen uses this, so they never disagree.
 */
export const isPending = (r: Pick<ExistingReminder, 'state' | 'remindAt' | 'deadlineAt'>, now: Date) =>
  r.state === 'scheduled' && r.deadlineAt > now && r.remindAt.getTime() > now.getTime() - DAY_MS;

export function deadlineOf(kind: ReminderKind, e: EventRecord): Date | null {
  const value =
    kind === 'registration' ? e.registrationClose : kind === 'submission' ? e.submissionDeadline : e.eventStart;
  return value ? toInstant(value, e.timezone, kind === 'event_start' ? 'start' : 'end') : null;
}

function slotTime(deadline: Date, daysBefore: number, s: ReminderSettings): Date {
  const [hour, minute] = s.sendTime.split(':').map(Number);
  return DateTime.fromJSDate(deadline, { zone: s.timezone })
    .minus({ days: daysBefore })
    .set({ hour, minute, second: 0, millisecond: 0 })
    .toJSDate();
}

export function planReminders(
  e: EventRecord,
  s: ReminderSettings,
  existing: ExistingReminder[],
  now: Date,
): PlannedReminder[] {
  const planned: PlannedReminder[] = [];

  for (const kind of REMINDER_KINDS) {
    const deadlineAt = deadlineOf(kind, e);
    if (!deadlineAt || deadlineAt <= now || !applies(kind, e)) continue;

    const iso = deadlineAt.toISOString();
    const forDeadline = existing.filter((r) => r.kind === kind && r.deadlineAt.getTime() === deadlineAt.getTime());
    const chosen = s.offsets[kind]
      .map((offset) => ({ key: `${kind}:${offset}:${iso}`, kind, deadlineAt, remindAt: slotTime(deadlineAt, offset, s) }))
      .filter((slot) => slot.remindAt < deadlineAt)
      .sort((a, b) => a.remindAt.getTime() - b.remindAt.getTime());
    // You have not said you are going, so one email is enough: the last one before it starts.
    const slots = kind === 'event_start' && startIsAllWeKnow(e) ? chosen.slice(-1) : chosen;

    const catchUpKey = `${kind}:now:${iso}`;
    const catchUp = forDeadline.find((r) => r.key === catchUpKey && r.state !== 'cancelled');
    const needsCatchUp =
      kind !== 'event_start' &&
      slots.some((slot) => slot.remindAt <= now) &&
      !forDeadline.some((r) => r.state === 'sent' || r.state === 'sending');

    const catchUpAt = catchUp?.remindAt ?? (needsCatchUp ? now : null);
    if (catchUpAt) planned.push({ key: catchUpKey, kind, deadlineAt, remindAt: catchUpAt });

    for (const slot of slots) {
      if (slot.remindAt > now) {
        if (!catchUpAt || slot.remindAt.getTime() - catchUpAt.getTime() >= MIN_GAP_MS) planned.push(slot);
      } else if (!needsCatchUp) {
        // An overdue row still waiting (deferred or being retried) keeps its own time.
        const waiting = forDeadline.find((r) => r.key === slot.key && r.state === 'scheduled');
        if (waiting) planned.push({ ...slot, remindAt: waiting.remindAt });
      }
    }

    for (const r of forDeadline) {
      // Snoozed and hand-added reminders are not in the setup, so they are carried over.
      const snoozed = r.key.startsWith(`${kind}:snooze:`) && r.state !== 'cancelled';
      const added = r.key.startsWith(`${kind}:custom:`) && (r.state !== 'cancelled' || r.remindAt > now);
      if (snoozed || added) {
        planned.push({ key: r.key, kind, deadlineAt, remindAt: r.remindAt });
      }
    }
  }

  return planned.sort((a, b) => a.remindAt.getTime() - b.remindAt.getTime());
}

export function diffReminders(planned: PlannedReminder[], existing: ExistingReminder[], now: Date): ReminderDiff {
  const byKey = new Map(existing.map((r) => [r.key, r]));
  const plannedKeys = new Set(planned.map((r) => r.key));
  const diff: ReminderDiff = { insert: [], revive: [], cancel: [], reschedule: [] };

  for (const p of planned) {
    const row = byKey.get(p.key);
    if (!row) {
      diff.insert.push(p);
      continue;
    }
    if (row.state === 'cancelled') diff.revive.push(row.id);
    else if (row.state !== 'scheduled' && row.state !== 'off') continue;
    // A row already due keeps its time; moving it would restart its wait.
    const moved = row.remindAt.getTime() !== p.remindAt.getTime();
    if (moved && p.remindAt > now) diff.reschedule.push({ id: row.id, remindAt: p.remindAt });
  }

  for (const row of existing) {
    // Unsent past its deadline: the timer decides whether it was missed.
    if (row.state === 'scheduled' && !plannedKeys.has(row.key) && row.deadlineAt > now) diff.cancel.push(row.id);
  }
  return diff;
}
