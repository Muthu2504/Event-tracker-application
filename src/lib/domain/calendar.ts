import { DateTime } from 'luxon';
import { tabOf, toInstant } from './dates';
import type { EventRecord, LocalDateTime } from './types';

export const GROUPS = ['Happening now', 'This week', 'Next two weeks', 'Later', 'No date yet', 'Past'] as const;
export type Group = (typeof GROUPS)[number];

export type DateKind = 'closes' | 'due' | 'starts';

/**
 * The date that matters next, and what it is: registration close while open (and you haven't
 * registered), your submission once you have, then the start. No kind once it is all behind you.
 */
export function nextDate(e: EventRecord, now: Date): { date: LocalDateTime | null; kind: DateKind | null } {
  const open = (v: LocalDateTime | null) => !!v && toInstant(v, e.timezone, 'end') >= now;
  const going = e.status === 'registered' || e.status === 'attended';
  if (!going && open(e.registrationClose)) return { date: e.registrationClose, kind: 'closes' };
  if (going && open(e.submissionDeadline)) return { date: e.submissionDeadline, kind: 'due' };
  const ahead = [e.submissionDeadline, e.eventStart].filter(open) as LocalDateTime[];
  const date = ahead.sort()[0];
  // Registration closed without you: the submission is not yours to chase.
  const missed = !going && !!e.registrationClose;
  if (date) return { date, kind: date !== e.submissionDeadline ? 'starts' : missed ? null : 'due' };
  return { date: e.eventStart ?? e.registrationClose ?? e.submissionDeadline, kind: null };
}

export const keyDate = (e: EventRecord, now: Date): LocalDateTime | null => nextDate(e, now).date;

/** You are going, and the only date it had was a deadline now behind you: its start is not known yet. */
export const awaitsDate = (e: EventRecord, now: Date) =>
  e.status === 'registered' && !e.eventStart && !e.eventEnd && !e.submissionDeadline
  && !!e.registrationClose && toInstant(e.registrationClose, e.timezone, 'end') < now;

/** Finished, turned down, or its last date has gone by. */
export function isOver(e: EventRecord, now: Date): boolean {
  if (e.status === 'skipped' || e.status === 'attended') return true;
  const tab = tabOf(e, now);
  if (tab !== 'upcoming') return tab === 'past';
  const key = keyDate(e, now);
  return !!key && !awaitsDate(e, now) && toInstant(key, e.timezone, 'end') < now;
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

/** What the calendar shows, both ends included. The unit says how far Earlier and Later move. */
export type Unit = 'weeks' | 'day' | 'week' | 'month' | 'year' | 'custom';
export interface Period { unit: Unit; from: string; to: string }
export type PeriodName = 'next-weeks' | Preset | 'custom';
export const PERIODS: readonly (readonly [PeriodName, string])[] = [['next-weeks', 'Next 5 weeks'], ...PRESETS, ['custom', 'Custom dates']];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isDay = (value: string | null | undefined): value is string => !!value && DAY.test(value) && DateTime.fromISO(value).isValid;
const plus = (day: string, by: object) => DateTime.fromISO(day).plus(by).toFormat('yyyy-MM-dd');
export const daysIn = ({ from, to }: Pick<Period, 'from' | 'to'>) => Math.round(DateTime.fromISO(to, { zone: 'utc' }).diff(DateTime.fromISO(from, { zone: 'utc' }), 'days').days) + 1;

export function periodOf(name: Exclude<PeriodName, 'custom'>, today: string): Period {
  if (name === 'next-weeks') {
    const { from } = rangeOf('this-week', today);
    return { unit: 'weeks', from, to: plus(from, { days: 34 }) };
  }
  const unit = name.endsWith('week') ? 'week' : name.endsWith('month') ? 'month' : name.endsWith('year') ? 'year' : 'day';
  return { unit, ...rangeOf(name, today) };
}

/** One step earlier (-1) or later (1). Five weeks move by four, so one stays in view. */
export function movePeriod(period: Period, n: number): Period {
  const { unit, from, to } = period;
  if (unit === 'custom' || unit === 'weeks') {
    const days = n * (unit === 'weeks' ? 28 : daysIn(period));
    return { unit, from: plus(from, { days }), to: plus(to, { days }) };
  }
  const start = DateTime.fromISO(from).plus({ [unit]: n });
  return { unit, from: start.toFormat('yyyy-MM-dd'), to: start.endOf(unit).toFormat('yyyy-MM-dd') };
}

/** The menu's name for a period, when it has one today. */
export function nameOfPeriod(period: Period, today: string): PeriodName | null {
  if (period.unit === 'custom') return 'custom';
  return PERIODS.map(([name]) => name).find((name) => {
    if (name === 'custom') return false;
    const p = periodOf(name, today);
    return p.unit === period.unit && p.from === period.from && p.to === period.to;
  }) ?? null;
}

/** Kept in the address, so Back from an event returns to the same dates. */
export function periodToQuery(period: Period, today: string): string {
  const name = nameOfPeriod(period, today);
  return name && name !== 'custom' ? `show=${name}` : `by=${period.unit}&from=${period.from}&to=${period.to}`;
}

export function periodFromQuery(search: string, today: string): Period | null {
  const query = new URLSearchParams(search);
  const [show, by, from, to] = ['show', 'by', 'from', 'to'].map((key) => query.get(key));
  const name = PERIODS.find(([n]) => n === show)?.[0];
  if (name && name !== 'custom') return periodOf(name, today);
  const unit = (['weeks', 'day', 'week', 'month', 'year', 'custom'] as const).find((u) => u === by);
  return unit && isDay(from) && isDay(to) && from <= to ? { unit, from, to } : null;
}
