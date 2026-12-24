import { DateTime } from 'luxon';
import { toInstant } from '@/lib/domain/dates';
import { clockText, dayText, type StepKind } from '@/lib/domain/journey';
import type { EventRecord, EventType, LocalDateTime, Mode, ReminderKind } from '@/lib/domain/types';

export const TYPE_LABEL: Record<EventType, string> = {
  hackathon: 'Hackathon', designathon: 'Designathon', conference: 'Conference', expo: 'Expo',
  workshop: 'Workshop', competition: 'Competition', meetup: 'Meetup',
};
export const MODE_LABEL: Record<Mode, string> = { online: 'Online', offline: 'Offline', hybrid: 'Hybrid' };
export const KIND_LABEL: Record<ReminderKind, string> = {
  registration: 'Registration', submission: 'Submission', event_start: 'Event start',
};

/** What each date is called, everywhere. */
export const KIND_DATE: Record<ReminderKind, string> = {
  registration: 'Registration closes', submission: 'Submission due', event_start: 'Starts',
};
/** The emails that belong to a step. */
export const KIND_OF: Record<StepKind, ReminderKind> = { closes: 'registration', due: 'submission', starts: 'event_start', on: 'event_start' };
/** What the main button says for a step. */
export const OPEN_LABEL: Record<StepKind, string> = {
  closes: 'Open registration', due: 'Open submission', starts: 'Open event page', on: 'Open event page',
};

export function feeLabel(e: EventRecord): string | null {
  if (e.feeType === 'free') return 'Free';
  if (e.feeType !== 'paid') return null;
  return e.feeAmount == null ? 'Paid' : money(e.feeAmount, e.currency);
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

/** Where it is, and that you can also join online when both are offered. */
export function whereText(e: EventRecord): string | null {
  if (e.mode === 'online') return ['Online', e.location].filter(Boolean).join(', ');
  const place = [e.location, e.country && !e.location?.includes(e.country) ? e.country : null].filter(Boolean).join(', ');
  return [place, e.mode === 'hybrid' ? 'also online' : null].filter(Boolean).join(', ') || null;
}

/** "IST", "PST": the short name people use, not an offset like GMT+5:30. */
export function zoneName(tz: string, at: Date): string {
  const short = DateTime.fromJSDate(at, { zone: tz }).setLocale('en-US').toFormat('ZZZZ');
  return /^GMT[+-]/.test(short) && (tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') ? 'IST' : short;
}

/** Keeps "Mon 4 Jan, 9 AM" on one line. */
const keep = (text: string) => text.replace(/ /g, '\u00a0');
const sameClock = (a: string, b: string, at: Date) =>
  DateTime.fromJSDate(at, { zone: a }).offset === DateTime.fromJSDate(at, { zone: b }).offset;

/** Start to end on the reader's own clock, and below it the event's own clock when that differs. */
export function whenText(e: EventRecord, userTz: string, now: Date): [string | null, string | null] {
  if (!e.eventStart && !e.eventEnd) return [null, null];
  const range = (tz: string) => {
    // A day given without a time is that day wherever you are.
    const show = (v: LocalDateTime) => {
      const timed = v.length > 10;
      const d = toInstant(v, e.timezone, 'start');
      return { day: dayText(d, timed ? tz : e.timezone, now), time: timed ? clockText(d, tz) : '' };
    };
    const text = (x: { day: string; time: string }) => [x.day, x.time].filter(Boolean).join(', ');
    if (!e.eventStart) return keep(`Until ${text(show(e.eventEnd!))}`);
    const from = show(e.eventStart);
    if (!e.eventEnd) return keep(text(from));
    const to = show(e.eventEnd);
    if (to.day !== from.day) return `${keep(text(from))} ${keep(`to ${text(to)}`)}`;
    return to.time ? `${keep(text(from))} ${keep(`to ${to.time}`)}` : keep(text(from));
  };
  const at = toInstant((e.eventStart ?? e.eventEnd)!, e.timezone, 'start');
  const timed = (e.eventStart ?? '').length > 10 || (e.eventEnd ?? '').length > 10;
  const other = timed && !sameClock(e.timezone, userTz, at) ? `${range(e.timezone)} ${zoneName(e.timezone, at)} at the event` : null;
  return [range(userTz), other];
}
