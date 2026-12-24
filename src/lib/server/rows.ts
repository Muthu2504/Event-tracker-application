import type { PlannedReminder } from '@/lib/domain/reminders';
import type { EventRecord } from '@/lib/domain/types';
import type { ReminderRow, UserSettings } from './store';

type Row = Record<string, unknown>;

const EVENT_COLUMNS: Record<keyof EventRecord, string> = {
  id: 'id', title: 'title', sourceUrl: 'source_url', canonicalUrl: 'canonical_url', type: 'type',
  organizer: 'organizer', description: 'description', imageUrl: 'image_url', mode: 'mode', location: 'location',
  country: 'country', feeType: 'fee_type', feeAmount: 'fee_amount', currency: 'currency', timezone: 'timezone',
  registrationOpen: 'registration_open', registrationClose: 'registration_close',
  submissionDeadline: 'submission_deadline', resultDate: 'result_date', eventStart: 'event_start',
  eventEnd: 'event_end', status: 'status', tags: 'tags', notes: 'notes',
  disabledReminders: 'disabled_reminders', createdAt: 'created_at', plan: 'plan',
};

const date = (v: unknown) => (v ? new Date(v as string) : null);

export function eventToRow(event: Partial<EventRecord>): Row {
  const row: Row = {};
  for (const [key, value] of Object.entries(event)) {
    const column = EVENT_COLUMNS[key as keyof EventRecord];
    if (column && value !== undefined) row[column] = value;
  }
  return row;
}

export function eventFromRow(row: Row): EventRecord {
  const event = Object.fromEntries(Object.entries(EVENT_COLUMNS).map(([key, column]) => [key, row[column] ?? null]));
  return {
    ...(event as unknown as EventRecord),
    feeAmount: row.fee_amount == null ? null : Number(row.fee_amount),
    createdAt: new Date(row.created_at as string).toISOString(),
    plan: Array.isArray(row.plan) ? row.plan : [], // the column can be missing until its migration has run
  };
}

export function reminderToRow(p: PlannedReminder, eventId: string, userId: string): Row {
  return {
    event_id: eventId, user_id: userId, key: p.key, kind: p.kind,
    remind_at: p.remindAt.toISOString(), deadline_at: p.deadlineAt.toISOString(),
  };
}

export function reminderFromRow(row: Row): ReminderRow {
  return {
    id: row.id as string,
    userId: row.user_id as string,
    eventId: row.event_id as string,
    key: row.key as string,
    kind: row.kind as ReminderRow['kind'],
    state: row.state as ReminderRow['state'],
    remindAt: new Date(row.remind_at as string),
    deadlineAt: new Date(row.deadline_at as string),
    attempts: row.attempts as number,
    lastError: (row.last_error as string | null) ?? null,
    sentAt: date(row.sent_at),
    acknowledgedAt: date(row.acknowledged_at),
  };
}

export function settingsToRow(s: UserSettings): Row {
  return {
    timezone: s.timezone, send_time: s.sendTime, offsets: s.offsets, feed_token: s.feedToken,
    last_timer_run: s.lastTimerRun?.toISOString() ?? null,
  };
}

export function settingsFromRow(row: Row): UserSettings {
  return {
    timezone: row.timezone as string,
    sendTime: row.send_time as string,
    offsets: row.offsets as UserSettings['offsets'],
    feedToken: row.feed_token as string,
    lastTimerRun: date(row.last_timer_run),
    emailsOn: row.emails_on !== false, // on until the column exists and says otherwise
  };
}
