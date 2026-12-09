import { describe, expect, it } from 'vitest';
import { calendarEntry, entryIcs, googleUrl, outlookUrl } from '@/lib/server/ics';
import { makeEvent } from '../fixtures';

const now = new Date('2027-03-01T00:00:00Z');

describe('calendarEntry', () => {
  it('is the registration deadline while you still need to register', () => {
    const entry = calendarEntry(makeEvent({ registrationClose: '2027-03-14T18:00', eventStart: '2027-03-20' }), now);
    expect(entry?.summary).toBe(`Registration closes: ${makeEvent().title}`);
    expect(entry).toMatchObject({ allDay: false, start: '20270314T120000Z', end: '20270314T123000Z' });
  });

  it('is the event itself once registered', () => {
    const entry = calendarEntry(makeEvent({ status: 'registered', registrationClose: '2027-03-14T18:00', eventStart: '2027-03-20', eventEnd: '2027-03-22' }), now);
    expect(entry).toMatchObject({ summary: makeEvent().title, allDay: true, start: '20270320', end: '20270323' });
  });

  it('is nothing when every date has passed or there are none', () => {
    expect(calendarEntry(makeEvent({ registrationClose: '2027-02-01', eventStart: '2027-02-10' }), now)).toBeNull();
    expect(calendarEntry(makeEvent({ registrationClose: null, eventStart: null }), now)).toBeNull();
  });
});

describe('add-to-calendar output', () => {
  const entry = calendarEntry(makeEvent({ title: 'A & B', status: 'registered', eventStart: '2027-03-20T10:00', location: 'Pune', sourceUrl: 'https://x.test/e' }), now)!;

  it('builds a Google link with UTC times', () => {
    const url = new URL(googleUrl(entry));
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(url.searchParams.get('text')).toBe('A & B');
    expect(url.searchParams.get('dates')).toBe('20270320T043000Z/20270320T053000Z');
    expect(url.searchParams.get('location')).toBe('Pune');
    expect(url.searchParams.get('details')).toBe('https://x.test/e');
  });

  it('builds an Outlook link with ISO times', () => {
    const url = new URL(outlookUrl(entry));
    expect(url.searchParams.get('subject')).toBe('A & B');
    expect(url.searchParams.get('startdt')).toBe('2027-03-20T04:30:00Z');
    expect(url.searchParams.get('enddt')).toBe('2027-03-20T05:30:00Z');
  });

  it('writes all-day dates the same way in every format', () => {
    const day = calendarEntry(makeEvent({ status: 'registered', eventStart: '2027-03-20' }), now)!;
    expect(new URL(googleUrl(day)).searchParams.get('dates')).toBe('20270320/20270321');
    expect(new URL(outlookUrl(day)).searchParams.get('allday')).toBe('true');
    expect(entryIcs(day, now)).toContain('DTSTART;VALUE=DATE:20270320');
  });

  it('downloads as a single-event calendar file', () => {
    const ics = entryIcs(entry, now);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain('DTSTART:20270320T043000Z');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
  });
});
