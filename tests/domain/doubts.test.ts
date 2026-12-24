import { describe, expect, it } from 'vitest';
import { closingDoubt, isOver } from '@/lib/domain/doubts';

const now = new Date('2026-12-24T08:00:00Z');
const doubt = (closes: string, starts = '') => closingDoubt(closes, starts, 'Asia/Kolkata', now);

describe('an event that is over', () => {
  it('counts its last day', () => {
    const over = (starts: string, ends = '') => isOver(starts, ends, 'Asia/Kolkata', now);
    expect(over('2024-11-30T10:00')).toBe(true);
    expect(over('2026-12-24T09:00')).toBe(false); // today
    expect(over('2026-12-20', '2026-12-25')).toBe(false); // on now
    expect(over('2026-12-20', '2026-12-22')).toBe(true);
    expect(over('')).toBe(false);
  });
});

describe('a closing date worth a second look', () => {
  it('has passed', () => {
    expect(doubt('2026-12-01')).toBe('This date has passed. Is the year right?');
    expect(doubt('2026-12-24T09:00')).toMatch(/has passed/);
    expect(doubt('2026-12-24')).toBeUndefined(); // open until the end of today
  });

  it('is after the start', () => {
    const late = 'Registration closes after the event starts. Is that right?';
    expect(doubt('2027-02-20', '2027-01-15')).toBe(late);
    expect(doubt('2027-01-15T12:00', '2027-01-15T10:00')).toBe(late);
    for (const [closes, starts] of [['2027-01-15', '2027-01-15T10:00'], ['2027-01-15', '2027-01-15'], ['2027-01-14', '2027-01-15'], ['2027-01-14', '']])
      expect(doubt(closes, starts)).toBeUndefined();
  });

  it('leaves an empty date alone', () => expect(doubt('', '2027-01-15')).toBeUndefined());
});
