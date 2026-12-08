import { describe, expect, it } from 'vitest';
import { tabOf, toInstant } from '@/lib/domain/dates';
import { IST, makeEvent } from '../fixtures';

const now = new Date('2027-03-12T10:00:00+05:30');

describe('toInstant', () => {
  it('treats a date-only deadline as 11:59 PM in the event timezone', () => {
    expect(toInstant('2027-03-14', IST, 'end').toISOString()).toBe('2027-03-14T18:29:00.000Z');
  });
  it('treats a date-only start as midnight', () => {
    expect(toInstant('2027-03-14', IST, 'start').toISOString()).toBe('2027-03-13T18:30:00.000Z');
  });
  it('uses the given time when there is one', () => {
    expect(toInstant('2027-03-14T18:00', IST, 'end').toISOString()).toBe('2027-03-14T12:30:00.000Z');
  });
});

describe('tabOf', () => {
  it.each([
    ['no dates', {}, 'upcoming'],
    ['start today, no end', { eventStart: '2027-03-12' }, 'ongoing'],
    ['ended yesterday', { eventStart: '2027-03-10', eventEnd: '2027-03-11' }, 'past'],
    ['starts later', { eventStart: '2027-03-20' }, 'upcoming'],
    ['only an end date, over', { eventEnd: '2027-03-11' }, 'past'],
    ['registration closed, event ahead', { registrationClose: '2027-03-01', eventStart: '2027-03-20' }, 'upcoming'],
  ] as const)('%s', (_name, over, tab) => {
    expect(tabOf(makeEvent(over), now)).toBe(tab);
  });

  it('ignores status', () => {
    expect(tabOf(makeEvent({ status: 'attended', eventStart: '2027-03-20' }), now)).toBe('upcoming');
  });
});
