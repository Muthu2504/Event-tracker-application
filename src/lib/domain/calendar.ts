import { DateTime } from 'luxon';
import { tabOf, toInstant } from './dates';
import type { EventRecord, LocalDateTime } from './types';

export const GROUPS = ['Happening now', 'This week', 'Next two weeks', 'Later', 'No date yet', 'Past'] as const;
export type Group = (typeof GROUPS)[number];

/** The date that matters next: registration close while open (and you haven't registered), then the start. */
export function keyDate(e: EventRecord, now: Date): LocalDateTime | null {
  const open = (v: LocalDateTime | null) => !!v && toInstant(v, e.timezone, 'end') >= now;
  const going = e.status === 'registered' || e.status === 'attended';
  if (!going && open(e.registrationClose)) return e.registrationClose;
  const ahead = [e.submissionDeadline, e.eventStart].filter(open) as LocalDateTime[];
  return ahead.sort()[0] ?? e.eventStart ?? e.registrationClose ?? e.submissionDeadline;
}

export function groupOf(e: EventRecord, userTz: string, now: Date): Group {
  const tab = tabOf(e, now);
  if (tab === 'ongoing') return 'Happening now';
  if (tab === 'past') return 'Past';
  const key = keyDate(e, now);
  if (!key) return 'No date yet';
  // The same calendar-day count the countdown uses: both ends in the user's timezone.
  const dayOf = (d: Date) => DateTime.fromJSDate(d, { zone: userTz }).startOf('day');
  const days = Math.round(dayOf(toInstant(key, e.timezone, 'end')).diff(dayOf(now), 'days').days);
  if (days < 0) return 'No date yet';
  return days <= 7 ? 'This week' : days <= 14 ? 'Next two weeks' : 'Later';
}

/** Whole weeks from Monday; null cells fall outside the month ('YYYY-MM'). */
export function monthDays(month: string): (string | null)[] {
  const first = DateTime.fromISO(`${month}-01`);
  const cells: (string | null)[] = Array(first.weekday - 1).fill(null);
  for (let day = 1; day <= first.daysInMonth!; day++) cells.push(`${month}-${String(day).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(null);
  return cells;
}

export const addMonths = (month: string, n: number) =>
  DateTime.fromISO(`${month}-01`).plus({ months: n }).toFormat('yyyy-MM');

export interface Mark {
  date: string;
  eventId: string;
  title: string;
  kind: 'deadline' | 'start';
  label: string;
}

const MARKED = [
  ['registrationClose', 'deadline', 'Registration closes'],
  ['submissionDeadline', 'deadline', 'Submission due'],
  ['eventStart', 'start', 'Event starts'],
] as const;

/** Deadlines and starts from one day to another, both included ('YYYY-MM-DD'). */
export function marksBetween(events: EventRecord[], from: string, to: string): Mark[] {
  return events
    .flatMap((e) =>
      MARKED.flatMap(([field, kind, label]) => {
        const date = e[field]?.slice(0, 10);
        return date && date >= from && date <= to ? [{ date, eventId: e.id, title: e.title, kind, label }] : [];
      }),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}

export const marksIn = (events: EventRecord[], month: string) => marksBetween(events, `${month}-01`, `${month}-31`);

export const PRESETS = [
  ['today', 'Today'], ['yesterday', 'Yesterday'], ['tomorrow', 'Tomorrow'],
  ['this-week', 'This week'], ['last-week', 'Last week'],
  ['this-month', 'This month'], ['last-month', 'Last month'],
  ['this-year', 'This year'], ['last-year', 'Last year'],
] as const;
export type Preset = (typeof PRESETS)[number][0];

/** The days a ready-made range covers, counted from today. Weeks start on Monday. */
export function rangeOf(preset: Preset, today: string): { from: string; to: string } {
  const now = DateTime.fromISO(today);
  const iso = (d: DateTime) => d.toFormat('yyyy-MM-dd');
  const whole = (d: DateTime, unit: 'day' | 'week' | 'month' | 'year') =>
    ({ from: iso(d.startOf(unit)), to: iso(d.endOf(unit)) });
  switch (preset) {
    case 'today': return whole(now, 'day');
    case 'yesterday': return whole(now.minus({ days: 1 }), 'day');
    case 'tomorrow': return whole(now.plus({ days: 1 }), 'day');
    case 'this-week': return whole(now, 'week');
    case 'last-week': return whole(now.minus({ weeks: 1 }), 'week');
    case 'this-month': return whole(now, 'month');
    case 'last-month': return whole(now.minus({ months: 1 }), 'month');
    case 'this-year': return whole(now, 'year');
    case 'last-year': return whole(now.minus({ years: 1 }), 'year');
  }
}
