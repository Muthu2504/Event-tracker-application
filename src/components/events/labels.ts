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
  if (e.feeType === 'free') return 'Free entry';
  if (e.feeType !== 'paid') return null;
  return e.feeAmount == null ? 'Paid entry' : `${money(e.feeAmount, e.currency)} entry`;
}

/** The currency's own sign where there is one; otherwise exactly what was typed. */
function money(amount: number, currency: string | null): string {
  if (currency) {
    try {
      const minimumFractionDigits = Number.isInteger(amount) ? 0 : 2;
      return new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits }).format(amount);
    } catch {
      // Not a currency code.
    }
  }
  return [currency, amount].filter(Boolean).join(' ');
}

const parse = (v: LocalDateTime) => DateTime.fromISO(v, { zone: 'utc' }).setLocale('en-US');

/** A stored wall-clock value, shown as written in the event's timezone. */
export function formatLocal(v: LocalDateTime): string {
  return parse(v).toFormat(v.length === 10 ? 'LLL d, yyyy' : 'LLL d, yyyy, h:mm a');
}

export function dateRange(e: EventRecord): string | null {
  const day = (d: DateTime) => d.toFormat('ccc, LLL d');
  if (!e.eventStart) return e.eventEnd ? `Until ${day(parse(e.eventEnd))}` : null;
  const start = parse(e.eventStart);
  if (!e.eventEnd || parse(e.eventEnd).hasSame(start, 'day')) return day(start);
  return `${day(start)} – ${day(parse(e.eventEnd))}`;
}

/** Registered or already attended: shown as "you're in" wherever the event appears. */
export const isGoing = (status: string) => status === 'registered' || status === 'attended';
