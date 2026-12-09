import { DateTime } from 'luxon';
import { eventEndInstant, toInstant } from '@/lib/domain/dates';
import type { EventRecord, LocalDateTime } from '@/lib/domain/types';

const escapeText = (v: string) =>
  v.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');

const utc = (d: Date) => DateTime.fromJSDate(d, { zone: 'utc' }).toFormat("yyyyMMdd'T'HHmmss'Z'");
const day = (v: LocalDateTime, plusDays = 0) =>
  DateTime.fromISO(v.slice(0, 10), { zone: 'utc' }).plus({ days: plusDays }).toFormat('yyyyMMdd');

/** Lines are limited to 75 bytes; longer ones continue after a space. */
const bytes = (v: string) => new TextEncoder().encode(v).length;
function fold(line: string): string {
  const parts: string[] = [];
  let current = '';
  for (const char of line) {
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes(current + char) > limit) {
      parts.push(current);
      current = '';
    }
    current += char;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/** One stretch of time: all-day dates (end exclusive, yyyyMMdd) or UTC stamps. */
interface Span { allDay: boolean; start: string; end: string }

function deadlineSpan(value: LocalDateTime, tz: string): Span {
  if (value.length === 10) return { allDay: true, start: day(value), end: day(value, 1) };
  const at = toInstant(value, tz, 'end');
  return { allDay: false, start: utc(new Date(at.getTime() - 30 * 60 * 1000)), end: utc(at) };
}

function eventSpan(e: EventRecord, start: LocalDateTime): Span {
  if (start.length === 10 && (!e.eventEnd || e.eventEnd.length === 10)) {
    return { allDay: true, start: day(start), end: day(e.eventEnd ?? start, 1) };
  }
  const from = toInstant(start, e.timezone, 'start');
  const to = e.eventEnd ? toInstant(e.eventEnd, e.timezone, 'end') : new Date(from.getTime() + 60 * 60 * 1000);
  return { allDay: false, start: utc(from), end: utc(to) };
}

const spanLines = (s: Span) =>
  s.allDay ? [`DTSTART;VALUE=DATE:${s.start}`, `DTEND;VALUE=DATE:${s.end}`] : [`DTSTART:${s.start}`, `DTEND:${s.end}`];

export interface CalendarEntry extends Span { id: string; summary: string; location: string | null; details: string | null }

/** The one date worth putting in a calendar: the deadline while you still need to register, otherwise the event. */
export function calendarEntry(e: EventRecord, now: Date): CalendarEntry | null {
  const base = { id: e.id, location: e.location, details: e.sourceUrl };
  if (e.status !== 'skipped' && e.status !== 'registered' && e.status !== 'attended' && e.registrationClose && toInstant(e.registrationClose, e.timezone, 'end') > now) {
    return { ...base, summary: `Registration closes: ${e.title}`, ...deadlineSpan(e.registrationClose, e.timezone) };
  }
  const over = eventEndInstant(e);
  if (e.eventStart && over && over > now) return { ...base, summary: e.title, ...eventSpan(e, e.eventStart) };
  return null;
}

const isoOf = (stamp: string) => DateTime.fromFormat(stamp, "yyyyMMdd'T'HHmmss'Z'", { zone: 'utc' }).toFormat("yyyy-MM-dd'T'HH:mm:ss'Z'");
const dashed = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;

export function googleUrl(entry: CalendarEntry): string {
  const q = new URLSearchParams({ action: 'TEMPLATE', text: entry.summary, dates: `${entry.start}/${entry.end}` });
  if (entry.location) q.set('location', entry.location);
  if (entry.details) q.set('details', entry.details);
  return `https://calendar.google.com/calendar/render?${q}`;
}

export function outlookUrl(entry: CalendarEntry): string {
  const q = new URLSearchParams({ path: '/calendar/action/compose', rru: 'addevent', subject: entry.summary });
  if (entry.allDay) {
    q.set('startdt', dashed(entry.start));
    q.set('enddt', dashed(entry.end));
    q.set('allday', 'true');
  } else {
    q.set('startdt', isoOf(entry.start));
    q.set('enddt', isoOf(entry.end));
  }
  if (entry.location) q.set('location', entry.location);
  if (entry.details) q.set('body', entry.details);
  return `https://outlook.live.com/calendar/0/deeplink/compose?${q}`;
}

function vevent(uid: string, now: Date, span: Span, summary: string, location: string | null, details: string | null): string[] {
  const lines = ['BEGIN:VEVENT', `UID:${uid}@pinned`, `DTSTAMP:${utc(now)}`, ...spanLines(span), `SUMMARY:${escapeText(summary)}`];
  if (location) lines.push(`LOCATION:${escapeText(location)}`);
  if (details) lines.push(`DESCRIPTION:${escapeText(details)}`);
  lines.push('END:VEVENT');
  return lines;
}

const wrap = (body: string[], name: string) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pinned//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${name}`, ...body, 'END:VCALENDAR']
    .map(fold).join('\r\n') + '\r\n';

/** A calendar file holding just this one entry, for the Download option. */
export function entryIcs(entry: CalendarEntry, now: Date): string {
  return wrap(vevent(`${entry.id}-add`, now, entry, entry.summary, entry.location, entry.details), 'Pinned');
}

export function buildFeed(events: EventRecord[], now: Date): string {
  const body: string[] = [];
  const add = (e: EventRecord, slot: string, summary: string, span: Span) =>
    body.push(...vevent(`${e.id}-${slot}`, now, span, summary, e.location, e.sourceUrl));

  for (const e of events) {
    if (e.status === 'skipped') continue;
    if (e.registrationClose) add(e, 'registration', `Registration closes: ${e.title}`, deadlineSpan(e.registrationClose, e.timezone));
    if (e.submissionDeadline) add(e, 'submission', `Submission closes: ${e.title}`, deadlineSpan(e.submissionDeadline, e.timezone));
    if (e.eventStart) add(e, 'event', e.title, eventSpan(e, e.eventStart));
  }
  return wrap(body, 'Pinned');
}
