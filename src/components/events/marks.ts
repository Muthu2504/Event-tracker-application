import { DateTime } from 'luxon';
import { toInstant } from '@/lib/domain/dates';
import { band, daysUntil, type Tone } from '@/lib/domain/journey';
import type { EventRecord } from '@/lib/domain/types';
import { KIND_DATE } from './labels';

/** `more`: a day of an event that began earlier. */
export interface Mark { day: string; event: EventRecord; label: string; tone?: Tone; more?: 'middle' | 'end' }

/** Every date of the events by the day it falls on for the reader. A registration you have done is left out. */
export function marksOf(events: EventRecord[], userTz: string, now: Date): Mark[] {
  const marks: Mark[] = [];
  const dayOf = (at: Date) => DateTime.fromJSDate(at, { zone: userTz });
  const today = dayOf(now).toFormat('yyyy-MM-dd');
  for (const event of events) {
    const going = event.status === 'registered' || event.status === 'attended';
    // Colour is time left, so a day gone by has none.
    const toneOn = (day: string, at: Date, isEvent: boolean): Tone | undefined =>
      going && isEvent ? 'set' : day < today ? undefined : band(daysUntil(at, now, userTz));
    const dates = [
      going ? null : [KIND_DATE.registration, event.registrationClose, 'end'] as const,
      [KIND_DATE.submission, event.submissionDeadline, 'end'] as const,
      [KIND_DATE.event_start, event.eventStart, 'start'] as const,
    ];
    for (const entry of dates) {
      if (!entry?.[1]) continue;
      const [label, value, side] = entry;
      const at = toInstant(value!, event.timezone, side);
      const day = dayOf(at).toFormat('yyyy-MM-dd');
      marks.push({ day, event, label, tone: toneOn(day, at, side === 'start') });
    }
    if (!event.eventStart || !event.eventEnd) continue;
    const last = dayOf(toInstant(event.eventEnd, event.timezone, 'end')).toFormat('yyyy-MM-dd');
    let next = dayOf(toInstant(event.eventStart, event.timezone, 'start')).plus({ days: 1 });
    for (let i = 0; i < 400 && next.toFormat('yyyy-MM-dd') <= last; i++, next = next.plus({ days: 1 })) {
      const day = next.toFormat('yyyy-MM-dd');
      marks.push({ day, event, label: day === last ? 'Ends' : 'Continues', tone: toneOn(day, next.toJSDate(), true), more: day === last ? 'end' : 'middle' });
    }
  }
  return marks.sort((a, b) => a.day.localeCompare(b.day) || Number(!!a.more) - Number(!!b.more));
}
