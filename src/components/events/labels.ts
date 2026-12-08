import { DateTime } from 'luxon';
import type { EventRecord, EventType, LocalDateTime, Mode, ReminderKind, Status } from '@/lib/domain/types';

export const TYPE_LABEL: Record<EventType, string> = {
  hackathon: 'Hackathon', designathon: 'Designathon', conference: 'Conference', expo: 'Expo',
  workshop: 'Workshop', competition: 'Competition', meetup: 'Meetup',
};
export const STATUS_LABEL: Record<Status, string> = {
  saved: 'Saved', interested: 'Interested', registered: 'Registered', skipped: 'Skipped', attended: 'Attended',
};
export const MODE_LABEL: Record<Mode, string> = { online: 'Online', offline: 'Offline', hybrid: 'Hybrid' };
export const KIND_LABEL: Record<ReminderKind, string> = {
  registration: 'Registration', submission: 'Submission', event_start: 'Event start',
};

export function feeLabel(e: EventRecord): string | null {
  if (e.feeType === 'free') return 'Free';
  if (e.feeType !== 'paid') return null;
  return e.feeAmount == null ? 'Paid' : [e.currency, e.feeAmount].filter(Boolean).join(' ');
}

const parse = (v: LocalDateTime) => DateTime.fromISO(v, { zone: 'utc' }).setLocale('en-US');

/** A stored wall-clock value, shown as written in the event's timezone. */
export function formatLocal(v: LocalDateTime): string {
  return parse(v).toFormat(v.length === 10 ? 'LLL d, yyyy' : 'LLL d, yyyy, h:mm a');
}

export function dateRange(e: EventRecord): string | null {
  if (!e.eventStart) return e.eventEnd ? `Until ${parse(e.eventEnd).toFormat('LLL d')}` : null;
  const start = parse(e.eventStart);
  const first = start.toFormat('LLL d');
  if (!e.eventEnd) return first;
  const end = parse(e.eventEnd);
  if (end.hasSame(start, 'day')) return first;
  return `${first} – ${end.toFormat(end.hasSame(start, 'month') ? 'd' : 'LLL d')}`;
}

/** Registered or already attended: shown as "you're in" wherever the event appears. */
export const isGoing = (status: string) => status === 'registered' || status === 'attended';
