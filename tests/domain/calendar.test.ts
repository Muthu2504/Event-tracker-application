import { describe, expect, it } from 'vitest';
import { addMonths, groupOf, keyDate, marksBetween, marksIn, monthDays, movePeriod, nextDate, periodFromQuery, periodOf, periodToQuery, rangeOf } from '@/lib/domain/calendar';
import { IST, makeEvent } from '../fixtures';

const now = new Date('2027-03-12T04:30:00Z'); // Friday 10:00 in India

describe('keyDate', () => {
  it('is the registration close while open, then the start', () => {
    const e = { registrationClose: '2027-03-20', eventStart: '2027-04-01' };
    expect(keyDate(makeEvent(e), now)).toBe('2027-03-20');
    expect(keyDate(makeEvent({ ...e, registrationClose: '2027-03-01' }), now)).toBe('2027-04-01');
    expect(keyDate(makeEvent({}), now)).toBeNull();
  });

  it('skips the registration close once you are registered', () => {
    const e = { status: 'registered' as const, registrationClose: '2027-03-20', eventStart: '2027-04-01' };
    expect(keyDate(makeEvent(e), now)).toBe('2027-04-01');
    expect(keyDate(makeEvent({ ...e, submissionDeadline: '2027-03-25' }), now)).toBe('2027-03-25');
  });
});

describe('nextDate', () => {
  const next = (over: Parameters<typeof makeEvent>[0]) => nextDate(makeEvent(over), now);
  const registered = { status: 'registered' as const, eventStart: '2027-03-13', submissionDeadline: '2027-03-15' };

  it('says what the date is', () => {
    expect(next({ registrationClose: '2027-03-20' })).toEqual({ date: '2027-03-20', kind: 'closes' });
    expect(next({ eventStart: '2027-04-01' })).toEqual({ date: '2027-04-01', kind: 'starts' });
  });

  it('puts your submission before the start once registered, even if the event starts first', () => {
    expect(next(registered)).toEqual({ date: '2027-03-15', kind: 'due' });
  });

  it('does not call a submission yours after registration closed on you', () => {
    expect(next({ registrationClose: '2027-03-01', submissionDeadline: '2027-03-15' }))
      .toEqual({ date: '2027-03-15', kind: null });
  });

  it('has no label once every date is behind you', () => {
    expect(next({ eventStart: '2027-03-01' })).toEqual({ date: '2027-03-01', kind: null });
    expect(next({})).toEqual({ date: null, kind: null });
  });
});

describe('groupOf', () => {
  it("counts days on the user's calendar, not the event's", () => {
    // 10:00 on Dec 9 in India; Dec 8 is not over yet in Los Angeles.
    const e = makeEvent({ timezone: 'America/Los_Angeles', registrationClose: '2026-12-08' });
    expect(groupOf(e, IST, new Date('2026-12-09T04:30:00Z'))).toBe('This week');
  });

  it('puts a submission due before the start first', () => {
    const e = makeEvent({ registrationClose: '2027-03-01', submissionDeadline: '2027-03-13', eventStart: '2027-04-01' });
    expect(keyDate(e, now)).toBe('2027-03-13');
    expect(groupOf(e, IST, now)).toBe('This week');
  });

  const group = (over: Parameters<typeof makeEvent>[0]) => groupOf(makeEvent(over), IST, now);
  it('groups by how soon the next date is', () => {
    expect(group({ registrationClose: '2027-03-19' })).toBe('This week');
    expect(group({ registrationClose: '2027-03-20' })).toBe('Next two weeks');
    expect(group({ registrationClose: '2027-03-26' })).toBe('Next two weeks');
    expect(group({ registrationClose: '2027-03-27' })).toBe('Later');
    expect(group({})).toBe('No date yet');
    expect(group({ registrationClose: '2027-03-01' })).toBe('No date yet'); // closed, nothing ahead
    expect(group({ eventStart: '2027-03-11', eventEnd: '2027-03-13' })).toBe('Happening now');
    expect(group({ eventStart: '2027-01-01' })).toBe('Past');
  });
});

describe('calendar month', () => {
  it('lays out whole weeks starting on Monday', () => {
    const december = monthDays('2026-12');
    expect(december.slice(0, 2)).toEqual([null, '2026-12-01']);
    expect(december.length % 7).toBe(0);
    expect(addMonths('2026-12', 1)).toBe('2027-01');
    expect(addMonths('2027-01', -1)).toBe('2026-12');
  });

  it('marks deadlines and starts in the month, in date order', () => {
    const marks = marksIn(
      [makeEvent({ title: 'A', registrationClose: '2027-03-20T18:00', submissionDeadline: '2027-04-02', eventStart: '2027-03-05' })],
      '2027-03',
    );
    expect(marks.map((m) => [m.date, m.kind, m.label])).toEqual([
      ['2027-03-05', 'start', 'Event starts'],
      ['2027-03-20', 'deadline', 'Registration closes'],
    ]);
  });
});

describe('ready-made ranges', () => {
  const today = '2027-03-12'; // a Friday
  it.each([
    ['today', '2027-03-12', '2027-03-12'],
    ['yesterday', '2027-03-11', '2027-03-11'],
    ['tomorrow', '2027-03-13', '2027-03-13'],
    ['this-week', '2027-03-08', '2027-03-14'],
    ['last-week', '2027-03-01', '2027-03-07'],
    ['this-month', '2027-03-01', '2027-03-31'],
    ['last-month', '2027-02-01', '2027-02-28'],
    ['this-year', '2027-01-01', '2027-12-31'],
    ['last-year', '2026-01-01', '2026-12-31'],
  ] as const)('%s runs from %s to %s', (preset, from, to) => {
    expect(rangeOf(preset, today)).toEqual({ from, to });
  });

  it('marks only what falls inside a range, both ends included', () => {
    const event = makeEvent({ registrationClose: '2027-03-08T23:00', eventStart: '2027-03-14', submissionDeadline: '2027-03-15' });
    expect(marksBetween([event], '2027-03-08', '2027-03-14').map((m) => m.date)).toEqual(['2027-03-08', '2027-03-14']);
  });
});

describe('the dates the calendar shows', () => {
  const today = '2027-03-12';
  it('moves by its own size, over month ends and years', () => {
    expect(movePeriod(periodOf('this-month', '2027-01-31'), 1)).toEqual({ unit: 'month', from: '2027-02-01', to: '2027-02-28' });
    expect(movePeriod(periodOf('this-week', '2027-01-01'), -1)).toEqual({ unit: 'week', from: '2026-12-21', to: '2026-12-27' });
    expect(movePeriod(periodOf('this-year', today), -1)).toEqual({ unit: 'year', from: '2026-01-01', to: '2026-12-31' });
    expect(movePeriod({ unit: 'custom', from: '2027-03-01', to: '2027-03-10' }, 1)).toEqual({ unit: 'custom', from: '2027-03-11', to: '2027-03-20' });
  });

  it('survives a trip through the address, and ignores a broken one', () => {
    const all = [periodOf('today', today), periodOf('last-week', today), movePeriod(periodOf('this-month', today), 5), { unit: 'custom' as const, from: '2027-01-01', to: '2027-12-31' }];
    for (const p of all) expect(periodFromQuery(`view=calendar&${periodToQuery(p, today)}`, today)).toEqual(p);
    for (const bad of ['', 'show=never', 'show=custom', 'by=custom&from=2027-02-31&to=2027-03-01', 'by=week&from=2027-03-09&to=2027-03-01'])
      expect(periodFromQuery(bad, today)).toBeNull();
  });
});
