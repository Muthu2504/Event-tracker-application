import { describe, expect, it } from 'vitest';
import { buildFeed } from '@/lib/server/ics';
import { makeEvent } from '../fixtures';

const now = new Date('2027-03-01T00:00:00Z');
const unfold = (ics: string) => ics.replace(/\r\n /g, '');

describe('buildFeed', () => {
  it('leaves out skipped events', () => {
    const feed = buildFeed([makeEvent({ title: 'Nope', status: 'skipped', eventStart: '2027-03-20' })], now);
    expect(feed).not.toContain('Nope');
  });

  it('writes deadlines and all-day events with an exclusive end', () => {
    const feed = buildFeed([makeEvent({ registrationClose: '2027-03-14T18:00', eventStart: '2027-03-20', eventEnd: '2027-03-22' })], now);
    expect(feed).toContain('UID:e1-registration@eventry');
    expect(feed).toContain('DTEND:20270314T123000Z');
    expect(feed).toContain('UID:e1-event@eventry');
    expect(feed).toContain('DTSTART;VALUE=DATE:20270320');
    expect(feed).toContain('DTEND;VALUE=DATE:20270323');
  });

  it('writes a timed event in UTC, one hour long without an end', () => {
    const feed = buildFeed([makeEvent({ eventStart: '2027-03-20T10:00' })], now);
    expect(feed).toContain('DTSTART:20270320T043000Z');
    expect(feed).toContain('DTEND:20270320T053000Z');
  });

  it('escapes text', () => {
    const feed = unfold(buildFeed([makeEvent({ title: 'a,b;c\\d\ne <x>', eventStart: '2027-03-20' })], now));
    expect(feed).toContain('SUMMARY:a\\,b\\;c\\\\d\\ne <x>');
  });

  it('uses CRLF and folds at 75 bytes without splitting characters', () => {
    const feed = buildFeed([makeEvent({ title: 'é₹'.repeat(80), eventStart: '2027-03-20' })], now);
    expect(feed.replace(/\r\n/g, '')).not.toContain('\n');
    for (const line of feed.split('\r\n')) expect(Buffer.byteLength(line)).toBeLessThanOrEqual(75);
    expect(unfold(feed)).toContain('é₹'.repeat(80));
  });
});
