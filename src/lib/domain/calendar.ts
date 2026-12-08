import { DateTime } from 'luxon';
import { tabOf, toInstant } from './dates';
import type { EventRecord, LocalDateTime } from './types';

export const GROUPS = ['Happening now', 'This week', 'Next two weeks', 'Later', 'No date yet', 'Past'] as const;
export type Group = (typeof GROUPS)[number];

/** The date that matters next: registration close while open, then the start. */
export function keyDate(e: EventRecord, now: Date): LocalDateTime | null {
  const open = (v: LocalDateTime | null) => !!v && toInstant(v, e.timezone, 'end') >= now;
  if (open(e.registrationClose)) return e.registrationClose;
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
  return days <= 7 ? 'This week' : days <= 21 ? 'Next two weeks' : 'Later';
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

export function marksIn(events: EventRecord[], month: string): Mark[] {
  return events
    .flatMap((e) =>
      MARKED.flatMap(([field, kind, label]) => {
        const date = e[field]?.slice(0, 10);
        return date?.startsWith(month) ? [{ date, eventId: e.id, title: e.title, kind, label }] : [];
      }),
    )
    .sort((a, b) => a.date.localeCompare(b.date));
}
