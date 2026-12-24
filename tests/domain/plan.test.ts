import { describe, expect, it } from 'vitest';
import { canPlan, stepForToday, suggestPlan } from '@/lib/domain/plan';
import { IST, makeEvent } from '../fixtures';

const now = new Date('2027-03-12T04:30:00Z');
const plan = (due: string) => suggestPlan('2027-03-12', due).map((s) => `${s.by.slice(8)} ${s.text}`);

describe('a plan for submitting', () => {
  it('works backwards, with fewer steps when there is less time', () => {
    expect(plan('2027-03-22')).toEqual(['14 Research', '16 Concept', '20 Design', '21 Export and check', '22 Submit']);
    expect(plan('2027-03-16')).toEqual(['13 Concept', '15 Design', '16 Submit']);
    expect(plan('2027-03-13')).toEqual(['12 Design', '13 Submit']);
    expect(plan('2027-03-12')).toEqual(['12 Submit']);
  });

  it('is always in order, and never past the day it is due', () => {
    for (let d = 0; d < 60; d++) {
      const due = new Date(Date.UTC(2027, 2, 12 + d)).toISOString().slice(0, 10);
      const days = suggestPlan('2027-03-12', due).map((s) => s.by);
      expect(days).toEqual([...days].sort());
      expect(days.at(-1)).toBe(due);
      expect(days[0] >= '2027-03-12').toBe(true);
    }
  });

  it('is for work that is still theirs to send in', () => {
    const event = { registrationClose: '2027-03-15', submissionDeadline: '2027-03-22' };
    expect(canPlan(makeEvent({ ...event, status: 'saved' }), now)).toBe(false); // register first
    expect(canPlan(makeEvent({ ...event, status: 'registered' }), now)).toBe(true);
    expect(canPlan(makeEvent({ submissionDeadline: '2027-03-01', status: 'registered' }), now)).toBe(false);
  });

  it('gives Home one step: the oldest that is due and not done', () => {
    const step = (text: string, by: string, done = false) => ({ text, by, done });
    const event = (id: string, ...steps: ReturnType<typeof step>[]) => makeEvent({ id, status: 'registered', submissionDeadline: '2027-03-22', plan: steps });
    expect(stepForToday([event('a', step('Later', '2027-03-14'))], now, IST)).toBeNull();
    expect(stepForToday([event('a', step('A', '2027-03-12')), event('b', step('Old', '2027-03-08', true), step('B', '2027-03-10'))], now, IST))
      .toMatchObject({ event: { id: 'b' }, index: 1, late: true });
  });
});
