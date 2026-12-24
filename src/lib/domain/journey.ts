import { DateTime } from 'luxon';
import { eventEndInstant, tabOf, toInstant } from './dates';
import type { EventRecord } from './types';

export type StepKind = 'closes' | 'due' | 'starts' | 'on';

/** One date of an event that is still ahead for the person. */
export interface Step {
  kind: StepKind;
  /** The moment to show. */
  at: Date;
  /** The moment it has gone by: a start given as a day lasts until that day is over. */
  until: Date;
  /** The date came without a time, so none is shown. */
  dateOnly: boolean;
}
export interface Stop { event: EventRecord; step: Step }

export type Tone = 'now' | 'soon' | 'later' | 'set';

const ORDER: Record<StepKind, number> = { closes: 0, due: 1, starts: 2, on: 3 };

/**
 * What is still ahead for the person, in order. Until they register, an open registration is the
 * only thing to do. A submission is theirs once they are in, or when there is nothing to register for.
 */
export function stepsOf(e: EventRecord, now: Date): Step[] {
  if (e.status === 'skipped' || e.status === 'attended' || tabOf(e, now) === 'past') return [];
  const deadline = (kind: StepKind, value: string | null): Step | null => {
    if (!value) return null;
    const at = toInstant(value, e.timezone, 'end');
    return at >= now ? { kind, at, until: at, dateOnly: value.length === 10 } : null;
  };
  const going = e.status === 'registered';
  const closes = going ? null : deadline('closes', e.registrationClose);
  if (closes) return [closes];

  const steps: Step[] = [];
  const due = going || !e.registrationClose ? deadline('due', e.submissionDeadline) : null;
  if (due) steps.push(due);
  if (e.eventStart) {
    const at = toInstant(e.eventStart, e.timezone, 'start');
    const until = toInstant(e.eventStart, e.timezone, 'end');
    if (until >= now) steps.push({ kind: 'starts', at, until, dateOnly: e.eventStart.length === 10 });
    else if (tabOf(e, now) === 'ongoing') {
      const end = eventEndInstant(e)!;
      steps.push({ kind: 'on', at: end, until: end, dateOnly: (e.eventEnd ?? '').length !== 16 });
    }
  }
  return steps.sort((a, b) => a.until.getTime() - b.until.getTime() || ORDER[a.kind] - ORDER[b.kind]);
}

export const nextStep = (e: EventRecord, now: Date): Step | null => stepsOf(e, now)[0] ?? null;

/** Every date ahead across all events, nearest first. Home moves through these one at a time. */
export function stopsOf(events: EventRecord[], now: Date): Stop[] {
  return events
    .flatMap((event) => stepsOf(event, now).map((step) => ({ event, step })))
    .sort((a, b) => a.step.until.getTime() - b.step.until.getTime()
      || ORDER[a.step.kind] - ORDER[b.step.kind]
      || a.event.createdAt.localeCompare(b.event.createdAt));
}

const local = (d: Date, tz: string) => DateTime.fromJSDate(d, { zone: tz }).setLocale('en-GB');

/** Whole calendar days from now, on the person's own calendar. */
export const daysUntil = (at: Date, now: Date, tz: string) =>
  Math.round(local(at, tz).startOf('day').diff(local(now, tz).startOf('day'), 'days').days);

/** Colour is time left; green once they are registered and only the event itself is ahead. */
export function toneOf(e: EventRecord, step: Step | null, now: Date, tz: string): Tone {
  if (!step) return e.status === 'registered' || e.status === 'attended' ? 'set' : 'later';
  if (e.status === 'registered' && (step.kind === 'starts' || step.kind === 'on')) return 'set';
  return band(daysUntil(step.at, now, tz));
}
export const band = (days: number): Tone => (days <= 3 ? 'now' : days <= 10 ? 'soon' : 'later');

export const clockText = (d: Date, tz: string) => {
  const at = local(d, tz);
  return `${at.hour % 12 || 12}${at.minute ? `:${at.toFormat('mm')}` : ''} ${at.hour < 12 ? 'AM' : 'PM'}`;
};

/** "Thu 24 Dec", "Thursday 24 December"; the year only when it is not this one. */
export function dayText(d: Date, tz: string, now: Date, long = false): string {
  const at = local(d, tz);
  const year = at.year === local(now, tz).year || (daysUntil(d, now, tz) > 0 && daysUntil(d, now, tz) < 180) ? '' : ' yyyy';
  return at.toFormat(long ? `cccc d LLLL${year}` : `ccc d LLL${year}`).replace('Sept', 'Sep');
}

const LEAD: Record<StepKind, string> = { closes: 'Register by', due: 'Submit by', starts: 'Starts', on: 'On now, until' };

/** "Register by tomorrow at 6 PM", "Starts Sat 23 Jan at 9 AM". */
export function stepText(step: Step, now: Date, tz: string, { long = false, relative = true } = {}): string {
  const days = daysUntil(step.at, now, tz);
  const time = step.dateOnly ? '' : clockText(step.at, tz);
  if (relative && days <= 0) {
    if (step.kind === 'closes' || step.kind === 'due') return `${step.kind === 'closes' ? 'Register' : 'Submit'} today${time ? ` by ${time}` : ''}`;
    if (step.kind === 'starts') return `Starts today${time ? ` at ${time}` : ''}`;
    return time ? `On now, until ${time}` : 'On today';
  }
  const day = relative && days === 1 ? 'tomorrow' : dayText(step.at, tz, now, long);
  return `${LEAD[step.kind]} ${day}${time ? ` at ${time}` : ''}`;
}

/** "Today", "Tomorrow", "12 days". */
export function leftText(step: Step, now: Date, tz: string): string {
  if (step.kind === 'on') return 'On now';
  const days = daysUntil(step.at, now, tz);
  return days <= 0 ? 'Today' : days === 1 ? 'Tomorrow' : `${days} days`;
}

/** What the sentence from stepText leaves open: "2 days left", "5 hours left". Empty when it already says today or tomorrow. */
export function remainingText(step: Step, now: Date, tz: string): string {
  const days = daysUntil(step.at, now, tz);
  if (days > 1) return `${days} days left`;
  if (days === 1 || step.dateOnly) return '';
  const minutes = Math.max(1, Math.floor((step.at.getTime() - now.getTime()) / 60_000));
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'minute' : 'minutes'} left`;
  const hours = Math.floor(minutes / 60);
  return `${hours} ${hours === 1 ? 'hour' : 'hours'} left`;
}

/** A deadline of theirs within three days: the only text that turns red. */
export const isHot = (step: Step, now: Date, tz: string) =>
  (step.kind === 'closes' || step.kind === 'due') && daysUntil(step.at, now, tz) <= 3;
