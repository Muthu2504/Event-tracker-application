import { describe, expect, it } from 'vitest';
import { isClosingSoon, urgencyOf } from '@/lib/domain/urgency';
import { IST, makeEvent } from '../fixtures';

const now = new Date('2027-03-12T10:00:00+05:30');

describe('urgencyOf', () => {
  it.each([
    ['2027-03-28', 'neutral', 'Closes Mar 28'],
    ['2027-03-21', 'info', '9 days left'],
    ['2027-03-14', 'warning', '2 days left'],
    ['2027-03-13', 'warning', '1 day left'],
    ['2027-03-12T18:00', 'danger', 'Closes today, 6 PM'],
    ['2027-03-13T09:00', 'danger', 'Closes tomorrow, 9 AM'],
    ['2027-03-12T18:30', 'danger', 'Closes today, 6:30 PM'],
    ['2027-03-11', 'closed', 'Closed'],
    [null, 'none', 'Add deadline'],
  ])('%s -> %s "%s"', (close, tone, label) => {
    expect(urgencyOf(close, IST, IST, now)).toMatchObject({ tone, label });
  });

  it('has a short form that does not repeat the date or time', () => {
    const short = (close: string) => urgencyOf(close, IST, IST, now).short;
    expect(short('2027-03-12T18:00')).toBe('Today');
    expect(short('2027-03-13T09:00')).toBe('Tomorrow');
    expect(short('2027-03-14')).toBe('2 days left');
    expect(short('2027-03-28')).toBe('16 days left');
    expect(short('2027-03-11')).toBe('Closed');
  });

  it('gives screen readers a full sentence', () => {
    expect(urgencyOf('2027-03-14', IST, IST, now).srLabel).toBe('Registration closes in 2 days');
  });
});

describe('isClosingSoon', () => {
  it.each([
    ['open, within 7 days', { registrationClose: '2027-03-18' }, true],
    ['interested', { registrationClose: '2027-03-18', status: 'interested' as const }, true],
    ['more than 7 days', { registrationClose: '2027-03-25' }, false],
    ['already closed', { registrationClose: '2027-03-11' }, false],
    ['already registered', { registrationClose: '2027-03-18', status: 'registered' as const }, false],
    ['no deadline', {}, false],
  ])('%s', (_name, over, expected) => {
    expect(isClosingSoon(makeEvent(over), now)).toBe(expected);
  });
});
