import { describe, expect, it } from 'vitest';
import { band, clockText, dayText, isHot, leftText, nextStep, remainingText, stepsOf, stepText, stopsOf, toneOf } from '@/lib/domain/journey';
import type { EventRecord } from '@/lib/domain/types';
import { IST, makeEvent } from '../fixtures';

const now = new Date('2027-03-12T04:30:00Z'); // Friday, 10:00 in India
const kinds = (over: Partial<EventRecord>) => stepsOf(makeEvent(over), now).map((s) => s.kind);
const step = (over: Partial<EventRecord>) => nextStep(makeEvent(over), now)!;

describe('what is still ahead', () => {
  const all = { registrationClose: '2027-03-14', submissionDeadline: '2027-03-18', eventStart: '2027-03-20' };

  it('is only the registration until you register', () => {
    expect(kinds(all)).toEqual(['closes']);
    expect(kinds({ ...all, status: 'interested' })).toEqual(['closes']);
  });
  it('is the submission and the start once you are in', () => {
    expect(kinds({ ...all, status: 'registered' })).toEqual(['due', 'starts']);
  });
  it('leaves out a submission when registration closed without you', () => {
    expect(kinds({ ...all, registrationClose: '2027-03-01' })).toEqual(['starts']);
  });
  it('counts a submission with nothing to register for', () => {
    expect(kinds({ submissionDeadline: '2027-03-18' })).toEqual(['due']);
  });
  it('is nothing for skipped, attended and past events, or without a date', () => {
    expect(kinds({ ...all, status: 'skipped' })).toEqual([]);
    expect(kinds({ ...all, status: 'attended' })).toEqual([]);
    expect(kinds({ eventStart: '2027-03-01' })).toEqual([]);
    expect(kinds({})).toEqual([]);
  });
  it('keeps a start given as a day until that day is over', () => {
    expect(kinds({ eventStart: '2027-03-12' })).toEqual(['starts']);
  });
  it('is the end while the event is on', () => {
    expect(step({ eventStart: '2027-03-11', eventEnd: '2027-03-13' })).toMatchObject({ kind: 'on', dateOnly: true });
  });
});

describe('all dates in order', () => {
  it('puts the nearest first, and a registration before a start at the same moment', () => {
    const list = stopsOf([
      makeEvent({ id: 'late', eventStart: '2027-04-10' }),
      makeEvent({ id: 'start', eventStart: '2027-03-15' }),
      makeEvent({ id: 'close', registrationClose: '2027-03-15', eventStart: '2027-03-30' }),
    ], now);
    expect(list.map((s) => s.event.id)).toEqual(['close', 'start', 'late']);
  });
  it('gives an event you are in one stop for each date', () => {
    const list = stopsOf([makeEvent({ status: 'registered', submissionDeadline: '2027-03-15', eventStart: '2027-03-20' })], now);
    expect(list.map((s) => s.step.kind)).toEqual(['due', 'starts']);
  });
});

describe('colour', () => {
  it('follows the time left', () => {
    expect([0, 3, 4, 10, 11].map(band)).toEqual(['now', 'now', 'soon', 'soon', 'later']);
  });
  it('turns green once only the event itself is left', () => {
    const e = makeEvent({ status: 'registered', submissionDeadline: '2027-03-13', eventStart: '2027-03-20' });
    expect(toneOf(e, nextStep(e, now), now, IST)).toBe('now'); // a submission of yours is still a deadline
    const free = makeEvent({ status: 'registered', eventStart: '2027-03-13' });
    expect(toneOf(free, nextStep(free, now), now, IST)).toBe('set');
  });
  it('is red text only for a deadline of yours within three days, never a start', () => {
    expect(isHot(step({ registrationClose: '2027-03-15' }), now, IST)).toBe(true);
    expect(isHot(step({ registrationClose: '2027-03-16' }), now, IST)).toBe(false);
    expect(isHot(step({ eventStart: '2027-03-13' }), now, IST)).toBe(false);
  });
});

describe('words', () => {
  const say = (over: Partial<EventRecord>, options = {}) => stepText(step(over), now, IST, options);

  it('says today and tomorrow, with the time only when it is known', () => {
    expect(say({ registrationClose: '2027-03-12T18:00' })).toBe('Register today by 6 PM');
    expect(say({ registrationClose: '2027-03-12' })).toBe('Register today');
    expect(say({ registrationClose: '2027-03-13T18:30' })).toBe('Register by tomorrow at 6:30 PM');
    expect(say({ eventStart: '2027-03-13T09:00' })).toBe('Starts tomorrow at 9 AM');
  });
  it('names a later day', () => {
    expect(say({ submissionDeadline: '2027-03-20' })).toBe('Submit by Sat 20 Mar');
    expect(say({ registrationClose: '2027-03-20' }, { long: true })).toBe('Register by Saturday 20 March');
    expect(say({ eventStart: '2027-03-13' }, { relative: false })).toBe('Starts Sat 13 Mar');
  });
  it('adds the year only when it could be mistaken', () => {
    expect(dayText(new Date('2028-01-05T04:30:00Z'), IST, now)).toBe('Wed 5 Jan 2028');
    expect(dayText(new Date('2028-01-05T04:30:00Z'), IST, new Date('2027-12-20T04:30:00Z'))).toBe('Wed 5 Jan');
    expect(dayText(new Date('2026-12-30T04:30:00Z'), IST, now)).toBe('Wed 30 Dec 2026');
  });
  it("counts days on the person's own calendar", () => {
    const at = step({ registrationClose: '2027-03-12T13:00' }); // three hours away, but past midnight in New York
    expect(leftText(at, now, IST)).toBe('Today');
    expect(leftText(at, now, 'America/New_York')).toBe('Tomorrow');
  });
  it('says how long is left', () => {
    expect(remainingText(step({ registrationClose: '2027-03-15' }), now, IST)).toBe('3 days left');
    expect(remainingText(step({ registrationClose: '2027-03-12T18:00' }), now, IST)).toBe('8 hours left');
    expect(remainingText(step({ registrationClose: '2027-03-12T10:01' }), now, IST)).toBe('1 minute left');
    expect(remainingText(step({ eventStart: '2027-03-11', eventEnd: '2027-03-15' }), now, IST)).toBe('3 days left');
  });
  it('does not say the same thing twice', () => {
    const both = (over: Partial<EventRecord>) => [say(over), remainingText(step(over), now, IST)];
    expect(both({ registrationClose: '2027-03-12' })).toEqual(['Register today', '']);
    expect(both({ registrationClose: '2027-03-13T18:00' })).toEqual(['Register by tomorrow at 6 PM', '']);
    expect(both({ eventStart: '2027-03-12' })).toEqual(['Starts today', '']);
    expect(both({ eventStart: '2027-03-11', eventEnd: '2027-03-13' })).toEqual(['On now, until tomorrow', '']);
    expect(both({ eventStart: '2027-03-11', eventEnd: '2027-03-12' })).toEqual(['On today', '']);
    expect(both({ eventStart: '2027-03-12T09:00', eventEnd: '2027-03-12T18:00' })).toEqual(['On now, until 6 PM', '8 hours left']);
  });
  it('writes noon and midnight plainly', () => {
    expect(clockText(new Date('2027-03-12T12:00:00Z'), 'utc')).toBe('12 PM');
    expect(clockText(new Date('2027-03-12T00:05:00Z'), 'utc')).toBe('12:05 AM');
  });
});
