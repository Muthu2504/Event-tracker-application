import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SETTINGS, diffReminders, isPending, planReminders,
  type ExistingReminder, type PlannedReminder, type ReminderState,
} from '@/lib/domain/reminders';
import { makeEvent } from '../fixtures';

const at = (iso: string) => new Date(iso);
const march1 = at('2027-03-01T00:00:00Z');
const reg = makeEvent({ registrationClose: '2027-03-15' });
const times = (list: PlannedReminder[]) => list.map((r) => `${r.kind} ${r.remindAt.toISOString()}`);
const rows = (list: PlannedReminder[], state: ReminderState = 'scheduled'): ExistingReminder[] =>
  list.map((r, i) => ({ ...r, id: `r${i}`, state }));

describe('planReminders', () => {
  it('plans 3 and 1 days before registration closes at 9 AM', () => {
    expect(times(planReminders(reg, DEFAULT_SETTINGS, [], march1))).toEqual([
      'registration 2027-03-12T03:30:00.000Z',
      'registration 2027-03-14T03:30:00.000Z',
    ]);
  });

  it('catches up right away when a slot has passed', () => {
    const now = at('2027-03-13T04:00:00Z');
    expect(times(planReminders(reg, DEFAULT_SETTINGS, [], now))).toEqual([
      `registration ${now.toISOString()}`,
      'registration 2027-03-14T03:30:00.000Z',
    ]);
  });

  it('drops a slot within 6 hours of the catch-up, even after the catch-up is sent', () => {
    const now = at('2027-03-14T00:00:00Z');
    const first = planReminders(reg, DEFAULT_SETTINGS, [], now);
    expect(times(first)).toEqual([`registration ${now.toISOString()}`]);
    const later = planReminders(reg, DEFAULT_SETTINGS, rows(first, 'sent'), at('2027-03-14T01:00:00Z'));
    expect(diffReminders(later, rows(first, 'sent'), at('2027-03-14T01:00:00Z')).insert).toEqual([]);
  });

  it('catches up a submission deadline too, but never an event start', () => {
    const e = makeEvent({ submissionDeadline: '2027-03-02' });
    expect(times(planReminders(e, DEFAULT_SETTINGS, [], march1))).toEqual([`submission ${march1.toISOString()}`]);
    const start = makeEvent({ eventStart: '2027-03-01T18:00', status: 'registered' });
    expect(planReminders(start, DEFAULT_SETTINGS, [], march1)).toEqual([]);
  });

  it('plans nothing for a passed deadline', () => {
    expect(planReminders(reg, DEFAULT_SETTINGS, [], at('2027-03-16T00:00:00Z'))).toEqual([]);
  });

  const full = { registrationClose: '2027-03-15', submissionDeadline: '2027-03-20', eventStart: '2027-03-25' };
  it.each([
    ['saved', ['registration', 'registration', 'submission']],
    ['interested', ['registration', 'registration', 'submission']],
    ['registered', ['submission', 'event_start']],
    ['skipped', []],
    ['attended', []],
  ] as const)('status %s', (status, kinds) => {
    const e = makeEvent({ ...full, status });
    expect(planReminders(e, DEFAULT_SETTINGS, [], march1).map((r) => r.kind)).toEqual(kinds);
  });

  it('skips kinds turned off for the event', () => {
    const e = makeEvent({ ...full, disabledReminders: ['registration'] });
    expect(planReminders(e, DEFAULT_SETTINGS, [], march1).map((r) => r.kind)).toEqual(['submission']);
  });

  it('keeps 9 AM local across daylight saving', () => {
    const e = makeEvent({ registrationClose: '2027-03-15', timezone: 'America/New_York' });
    const settings = { ...DEFAULT_SETTINGS, timezone: 'America/New_York' };
    expect(times(planReminders(e, settings, [], march1))).toEqual([
      'registration 2027-03-12T14:00:00.000Z',
      'registration 2027-03-14T13:00:00.000Z',
    ]);
  });
});

describe('diffReminders', () => {
  const planned = planReminders(reg, DEFAULT_SETTINGS, [], march1);
  const replan = (existing: ExistingReminder[], settings = DEFAULT_SETTINGS, e = reg, now = march1) =>
    diffReminders(planReminders(e, settings, existing, now), existing, now);

  it('is empty when nothing changed', () => {
    expect(replan(rows(planned))).toEqual({ insert: [], revive: [], cancel: [], reschedule: [] });
  });

  it('moves unsent reminders on a timezone change and leaves sent ones alone', () => {
    const existing = rows(planned);
    existing[0].state = 'sent';
    const diff = replan(existing, { ...DEFAULT_SETTINGS, timezone: 'Europe/London' });
    expect(diff.insert).toEqual([]);
    expect(diff.cancel).toEqual([]);
    expect(diff.revive).toEqual([]);
    expect(diff.reschedule).toEqual([{ id: 'r1', remindAt: at('2027-03-14T09:00:00Z') }]);
  });

  it('replaces unsent reminders when the deadline changes', () => {
    const diff = replan(rows(planned), DEFAULT_SETTINGS, makeEvent({ registrationClose: '2027-03-20' }));
    expect(diff.cancel).toEqual(['r0', 'r1']);
    expect(diff.insert).toHaveLength(2);
  });

  it('cancels on skip and revives on return', () => {
    expect(replan(rows(planned), DEFAULT_SETTINGS, { ...reg, status: 'skipped' }).cancel).toEqual(['r0', 'r1']);
    expect(replan(rows(planned, 'cancelled')).revive).toEqual(['r0', 'r1']);
  });

  it('keeps a deferred event-start reminder when the event is edited', () => {
    const e = makeEvent({ eventStart: '2027-03-20', status: 'registered' });
    const existing = rows(planReminders(e, DEFAULT_SETTINGS, [], march1));
    existing[0].remindAt = at('2027-03-19T09:30:00Z'); // pushed back by the 6 hour spacing
    const now = at('2027-03-19T05:00:00Z');
    expect(replan(existing, DEFAULT_SETTINGS, e, now)).toEqual({ insert: [], revive: [], cancel: [], reschedule: [] });
  });

  it('leaves an unsent reminder past its deadline for the timer to report', () => {
    const diff = replan(rows(planned), DEFAULT_SETTINGS, reg, at('2027-03-16T00:00:00Z'));
    expect(diff.cancel).toEqual([]);
  });

  it('keeps a snoozed reminder while it still applies', () => {
    const snooze: ExistingReminder = {
      id: 's', state: 'scheduled', kind: 'registration', key: `registration:snooze:${planned[0].deadlineAt.toISOString()}:r0`,
      remindAt: at('2027-03-13T05:00:00Z'), deadlineAt: planned[0].deadlineAt,
    };
    const existing = [...rows(planned, 'sent'), snooze];
    expect(replan(existing).cancel).toEqual([]);
    expect(replan(existing, DEFAULT_SETTINGS, { ...reg, status: 'registered' }).cancel).toEqual(['s']);
  });
});

describe('an event with only a start date', () => {
  const start = { eventStart: '2027-03-25T18:00' };
  it('gets one email the day before, though you have not registered', () => {
    for (const status of ['saved', 'interested'] as const) {
      expect(times(planReminders(makeEvent({ ...start, status }), DEFAULT_SETTINGS, [], march1)))
        .toEqual(['event_start 2027-03-24T03:30:00.000Z']);
    }
  });

  it('gets one even when several days are chosen, and no second one after it is sent', () => {
    const several = { ...DEFAULT_SETTINGS, offsets: { ...DEFAULT_SETTINGS.offsets, event_start: [7, 3, 1] } };
    const first = planReminders(makeEvent(start), several, [], march1);
    expect(times(first)).toEqual(['event_start 2027-03-24T03:30:00.000Z']);
    const now = at('2027-03-24T04:00:00Z');
    expect(planReminders(makeEvent(start), several, rows(first, 'sent'), now)).toEqual([]);
  });

  it('gets none when a deadline is known, or when you are not going', () => {
    const kinds = (over: object) => planReminders(makeEvent({ ...start, ...over }), DEFAULT_SETTINGS, [], march1).map((r) => r.kind);
    expect(kinds({ registrationClose: '2027-03-15' })).not.toContain('event_start');
    expect(kinds({ submissionDeadline: '2027-03-15' })).not.toContain('event_start');
    expect(kinds({ status: 'skipped' })).toEqual([]);
  });
});

describe('isPending', () => {
  const r = { ...planReminders(reg, DEFAULT_SETTINGS, [], march1)[0], id: 'r', state: 'scheduled' as const };
  const after = (h: number) => new Date(r.remindAt.getTime() + h * 3_600_000);
  it('counts one that is just due, for a day, and never past its deadline', () => {
    expect(isPending(r, after(-1))).toBe(true);
    expect(isPending(r, after(5))).toBe(true);
    expect(isPending(r, after(25))).toBe(false);
    expect(isPending({ ...r, deadlineAt: after(2) }, after(5))).toBe(false);
    expect(isPending({ ...r, state: 'sent' }, after(-1))).toBe(false);
  });
});
