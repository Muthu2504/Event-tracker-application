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

/** Whether this kind of date still matters for the event's status, switched off or not. */
export const matters = (kind: ReminderKind, status: Status) => APPLIES[kind].includes(status);

export function applies(kind: ReminderKind, e: Pick<EventRecord, 'status' | 'disabledReminders'>): boolean {
  return matters(kind, e.status) && !e.disabledReminders.includes(kind);
}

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
    const slots = s.offsets[kind]
      .map((offset) => ({ key: `${kind}:${offset}:${iso}`, kind, deadlineAt, remindAt: slotTime(deadlineAt, offset, s) }))
      .filter((slot) => slot.remindAt < deadlineAt);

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
