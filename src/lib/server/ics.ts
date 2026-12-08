import { DateTime } from 'luxon';
import { toInstant } from '@/lib/domain/dates';
import type { EventRecord, LocalDateTime } from '@/lib/domain/types';

const escapeText = (v: string) =>
  v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');

const utc = (d: Date) => DateTime.fromJSDate(d, { zone: 'utc' }).toFormat("yyyyMMdd'T'HHmmss'Z'");
const day = (v: LocalDateTime, plusDays = 0) =>
  DateTime.fromISO(v.slice(0, 10), { zone: 'utc' }).plus({ days: plusDays }).toFormat('yyyyMMdd');

/** Lines are limited to 75 bytes; longer ones continue after a space. */
function fold(line: string): string {
  const parts: string[] = [];
  let current = '';
  for (const char of line) {
    const limit = parts.length === 0 ? 75 : 74;
    if (Buffer.byteLength(current + char) > limit) {
      parts.push(current);
      current = '';
    }
    current += char;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

function deadlineTimes(value: LocalDateTime, tz: string): string[] {
  if (value.length === 10) return [`DTSTART;VALUE=DATE:${day(value)}`, `DTEND;VALUE=DATE:${day(value, 1)}`];
  const at = toInstant(value, tz, 'end');
  return [`DTSTART:${utc(new Date(at.getTime() - 30 * 60 * 1000))}`, `DTEND:${utc(at)}`];
}

function eventTimes(e: EventRecord, start: LocalDateTime): string[] {
  if (start.length === 10 && (!e.eventEnd || e.eventEnd.length === 10)) {
    return [`DTSTART;VALUE=DATE:${day(start)}`, `DTEND;VALUE=DATE:${day(e.eventEnd ?? start, 1)}`];
  }
  const from = toInstant(start, e.timezone, 'start');
  const to = e.eventEnd ? toInstant(e.eventEnd, e.timezone, 'end') : new Date(from.getTime() + 60 * 60 * 1000);
  return [`DTSTART:${utc(from)}`, `DTEND:${utc(to)}`];
}

export function buildFeed(events: EventRecord[], now: Date): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Eventry//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Eventry'];

  const add = (e: EventRecord, slot: string, summary: string, times: string[]) => {
    lines.push('BEGIN:VEVENT', `UID:${e.id}-${slot}@eventry`, `DTSTAMP:${utc(now)}`, ...times, `SUMMARY:${escapeText(summary)}`);
    if (e.location) lines.push(`LOCATION:${escapeText(e.location)}`);
    if (e.sourceUrl) lines.push(`DESCRIPTION:${escapeText(e.sourceUrl)}`);
    lines.push('END:VEVENT');
  };

  for (const e of events) {
    if (e.status === 'skipped') continue;
    if (e.registrationClose) {
      add(e, 'registration', `Registration closes: ${e.title}`, deadlineTimes(e.registrationClose, e.timezone));
    }
    if (e.submissionDeadline) {
      add(e, 'submission', `Submission closes: ${e.title}`, deadlineTimes(e.submissionDeadline, e.timezone));
    }
    if (e.eventStart) add(e, 'event', e.title, eventTimes(e, e.eventStart));
  }

  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
