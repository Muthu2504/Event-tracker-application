import { beforeEach, describe, expect, it } from 'vitest';
import { createEvent, setStatus, updateEvent } from '@/lib/server/events';
import { addReminder, listPast, listUpcoming, setReminderOn, snoozeReminder } from '@/lib/server/reminders';
import { ensureSettings, updateSettings } from '@/lib/server/settings';
import type { Store } from '@/lib/server/store';
import { MemoryDb } from '../fakes';

const now = new Date('2027-03-01T00:00:00Z');
const ID = '3f1b2c4d-1111-4222-8333-444455556666';
// Registration closes 15 Mar (India); automatic reminders on 12 and 14 Mar at 09:00.
const input = { title: 'Build Weekend', timezone: 'Asia/Kolkata', registrationClose: '2027-03-15' };
const at = (d: Date | string) => new Date(d).toISOString().slice(0, 16);

let db: MemoryDb;
let store: Store;
const upcoming = () => listUpcoming(store, now);
const shown = async () => (await upcoming()).map((r) => `${at(r.remindAt)} ${r.on ? 'on' : 'off'}${r.own ? ' own' : ''}`);
const replan = () => updateEvent(store, ID, input, now);

beforeEach(async () => {
  db = new MemoryDb();
  store = db.forUser('u1');
  await ensureSettings(store, 'Asia/Kolkata', now);
  await createEvent(store, input, { requestId: ID }, now);
});

describe('upcoming reminders', () => {
  it('lists them soonest first with the event they belong to', async () => {
    expect(await shown()).toEqual(['2027-03-12T03:30 on', '2027-03-14T03:30 on']);
    expect((await upcoming())[0]).toMatchObject({ eventId: ID, title: 'Build Weekend', kind: 'registration', own: false });
  });

  it('leaves out events that no longer need them', async () => {
    await setStatus(store, ID, 'registered', now);
    expect(await shown()).toEqual([]);
  });
});

describe('turning one off', () => {
  it('stays off when the event is planned again, and can be turned back on', async () => {
    const [first] = await upcoming();
    await setReminderOn(store, first.id, false, now);
    await replan();
    expect(await shown()).toEqual(['2027-03-12T03:30 off', '2027-03-14T03:30 on']);
    expect(db.reminders.filter((r) => r.state === 'scheduled')).toHaveLength(1);
    await setReminderOn(store, first.id, true, now);
    expect(await shown()).toEqual(['2027-03-12T03:30 on', '2027-03-14T03:30 on']);
  });

  it('disappears when its day is removed from the setup', async () => {
    await setReminderOn(store, (await upcoming())[0].id, false, now);
    await updateSettings(store, { timezone: 'Asia/Kolkata', sendTime: '09:00', offsets: { registration: [1], submission: [], event_start: [] } }, now);
    expect(await shown()).toEqual(['2027-03-14T03:30 on']);
  });

  it('cannot touch a reminder that is not yours', async () => {
    const [first] = await upcoming();
    expect(await setReminderOn(db.forUser('u2'), first.id, false, now)).toMatchObject({ ok: false });
    expect(await shown()).toEqual(['2027-03-12T03:30 on', '2027-03-14T03:30 on']);
  });
});

describe('snooze', () => {
  it('moves a reminder one day later, and it stays moved', async () => {
    expect(await snoozeReminder(store, (await upcoming())[0].id, now)).toMatchObject({ ok: true });
    await replan();
    expect(await shown()).toEqual(['2027-03-13T03:30 on own', '2027-03-14T03:30 on']);
  });

  it('refuses to move past the deadline', async () => {
    const last = (await upcoming())[1];
    await snoozeReminder(store, last.id, now); // 15 Mar 09:00 is still before the end of 15 Mar
    const moved = (await upcoming()).find((r) => r.own)!;
    expect(await snoozeReminder(store, moved.id, now)).toMatchObject({ ok: false });
  });
});

describe('your own reminder', () => {
  const add = (when: string) => addReminder(store, ID, { kind: 'registration', at: when }, now);

  it('is added at your local time and survives replanning', async () => {
    expect(await add('2027-03-05T18:00')).toMatchObject({ ok: true });
    await replan();
    expect(await shown()).toEqual(['2027-03-05T12:30 on own', '2027-03-12T03:30 on', '2027-03-14T03:30 on']);
  });

  it('is removed when turned off, and can be added again', async () => {
    await add('2027-03-05T18:00');
    await setReminderOn(store, (await upcoming())[0].id, false, now);
    await replan();
    expect(await shown()).toEqual(['2027-03-12T03:30 on', '2027-03-14T03:30 on']);
    await add('2027-03-05T18:00');
    expect((await shown())[0]).toBe('2027-03-05T12:30 on own');
  });

  it('comes back after the status is changed and changed back', async () => {
    await add('2027-03-05T18:00');
    await setStatus(store, ID, 'skipped', now);
    await setStatus(store, ID, 'saved', now);
    expect((await shown())[0]).toBe('2027-03-05T12:30 on own');
  });

  it.each([
    ['2027-02-20T09:00', 'in the past'],
    ['2027-03-16T09:00', 'after the deadline'],
    ['tomorrow', 'not a time'],
  ])('refuses %s (%s)', async (when) => {
    expect(await add(when)).toMatchObject({ ok: false });
    expect(await shown()).toHaveLength(2);
  });
});

describe('what the activity page lists', () => {
  it('leaves out dates that passed, are switched off, or no longer matter', async () => {
    expect(await listUpcoming(store, new Date('2027-03-16T00:00:00Z'))).toEqual([]);
    await store.updateEvent(ID, { disabledReminders: ['registration'] });
    expect(await upcoming()).toEqual([]);
    await store.updateEvent(ID, { disabledReminders: [] });
    expect(await upcoming()).toHaveLength(2);
    await setStatus(store, ID, 'registered', now);
    expect(await upcoming()).toEqual([]);
  });

  it('says when a send failed and is being tried again', async () => {
    expect((await upcoming())[0].retrying).toBe(false);
    await db.admin().markRetry(db.reminders[0].id, 'down');
    expect((await upcoming())[0].retrying).toBe(true);
  });

  it('keeps what was sent and what never was, newest first, of this person only', async () => {
    expect(await listPast(store)).toEqual([]);
    await db.admin().markSent(db.reminders[0].id, new Date('2027-03-12T03:35:00Z'));
    await db.admin().markState(db.reminders[1].id, 'missed');
    expect((await listPast(store)).map((r) => [r.title, r.sent, at(r.at)])).toEqual([
      ['Build Weekend', false, '2027-03-14T03:30'], ['Build Weekend', true, '2027-03-12T03:35'],
    ]);
    expect(await listPast(store, 1)).toHaveLength(1);
    expect(await listPast(db.forUser('u2'))).toEqual([]);
    await store.softDelete(ID, now);
    expect(await listPast(store)).toEqual([]);
  });
});
