import { DateTime } from 'luxon';
import type { EventRecord, LocalDateTime } from './types';

/** A date without a time means the first or the last minute of that day in `tz`. */
export function toInstant(value: LocalDateTime, tz: string, dateOnly: 'start' | 'end'): Date {
  const full = value.length === 10 ? `${value}T${dateOnly === 'start' ? '00:00' : '23:59'}` : value;
  return DateTime.fromISO(full, { zone: tz }).toJSDate();
}

/** The instant the event is over, or null when it has no dates. */
export function eventEndInstant(e: EventRecord): Date | null {
  if (e.eventEnd) return toInstant(e.eventEnd, e.timezone, 'end');
  if (e.eventStart) return toInstant(e.eventStart.slice(0, 10), e.timezone, 'end');
  return null;
}

export function tabOf(e: EventRecord, now: Date): 'upcoming' | 'ongoing' | 'past' {
  const end = eventEndInstant(e);
  if (end && end < now) return 'past';
  if (e.eventStart && toInstant(e.eventStart, e.timezone, 'start') <= now) return 'ongoing';
  return 'upcoming';
}
