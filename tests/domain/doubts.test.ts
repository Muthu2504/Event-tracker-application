import { describe, expect, it } from 'vitest';
import { closingDoubt } from '@/lib/domain/doubts';

const now = new Date('2026-12-24T08:00:00Z');
const doubt = (closes: string, starts = '') => closingDoubt(closes, starts, 'Asia/Kolkata', now);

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
