import { beforeEach, describe, expect, it } from 'vitest';
import {
  createEvent, deleteEvent, restoreEvent, setReminderEnabled, setStatus, updateEvent,
} from '@/lib/server/events';
import type { Store } from '@/lib/server/store';
import { MemoryDb } from '../fakes';

const now = new Date('2027-03-01T00:00:00Z');
const ID = '3f1b2c4d-1111-4222-8333-444455556666';
const ID2 = '3f1b2c4d-1111-4222-8333-444455556667';
const input = { title: 'Build Weekend', timezone: 'Asia/Kolkata', registrationClose: '2027-03-15' };

let db: MemoryDb;
let store: Store;
const states = () => db.reminders.map((r) => `${r.kind}:${r.state}`);

beforeEach(() => {
  db = new MemoryDb();
  store = db.forUser('u1');
});

describe('createEvent', () => {
  it('saves, plans reminders and says when they will arrive', async () => {
    const result = await createEvent(store, input, { requestId: ID }, now);
    expect(result).toEqual({ ok: true, id: ID, message: 'Saved. Reminders set for 12 Mar and 14 Mar.' });
    expect(states()).toEqual(['registration:scheduled', 'registration:scheduled']);
  });

  it('says why when no reminders will be sent', async () => {
    const save = async (dates: object) => {
      const result = await createEvent(store, { title: 'x', timezone: 'UTC', ...dates }, { requestId: crypto.randomUUID() }, now);
      return result.message;
    };
    expect(await save({})).toBe('Saved. No reminders, because it has no dates yet.');
    expect(await save({ registrationClose: '2020-01-01' })).toBe('Saved. No reminders, because the closing date has passed.');
    expect(await save({ registrationClose: '2020-01-01', eventStart: '2099-01-01' })).toBe('Saved. No reminders, because the closing date has passed.');
    expect(await save({ eventStart: '2020-01-01' })).toBe('Saved. No reminders, because the event is already over.');
    expect(await save({ registrationClose: '2020-01-01', submissionDeadline: '2020-02-01' })).toBe('Saved. No reminders, because its dates have passed.');
  });

  it('creates one event when the same form is submitted twice', async () => {
    await Promise.all([
      createEvent(store, input, { requestId: ID }, now),
      createEvent(store, input, { requestId: ID }, now),
    ]);
    expect(await store.listEvents()).toHaveLength(1);
    expect(db.reminders).toHaveLength(2);
  });

  it('reports field errors and saves nothing', async () => {
    const result = await createEvent(store, { ...input, title: '' }, { requestId: ID }, now);
    expect(result).toEqual({ ok: false, errors: { title: 'Add a title.' } });
    expect(await store.listEvents()).toEqual([]);
  });

  it('warns about a link already saved, unless told to save anyway', async () => {
    await createEvent(store, { ...input, sourceUrl: 'https://a.com/e' }, { requestId: ID }, now);
    const again = { ...input, sourceUrl: 'https://A.com/e/?utm_source=ig' };
    expect(await createEvent(store, again, { requestId: ID2 }, now)).toEqual({ ok: false, duplicateId: ID });
    expect(await createEvent(store, again, { requestId: ID2, allowDuplicate: true }, now)).toMatchObject({ ok: true });
  });
});

describe('changes', () => {
  beforeEach(async () => {
    await createEvent(store, input, { requestId: ID }, now);
  });

  it('stops registration reminders once registered, and brings them back', async () => {
    await setStatus(store, ID, 'registered', now);
    expect(states()).toEqual(['registration:cancelled', 'registration:cancelled']);
    await setStatus(store, ID, 'interested', now);
    expect(states()).toEqual(['registration:scheduled', 'registration:scheduled']);
  });

  it('rejects an unknown status', async () => {
    expect(await setStatus(store, ID, 'maybe', now)).toMatchObject({ ok: false });
  });

  it('turns one kind of reminder off and on', async () => {
    await setReminderEnabled(store, ID, 'registration', false, now);
    expect((await store.getEvent(ID))!.disabledReminders).toEqual(['registration']);
    expect(states()).toEqual(['registration:cancelled', 'registration:cancelled']);
    await setReminderEnabled(store, ID, 'registration', true, now);
    expect(states()).toEqual(['registration:scheduled', 'registration:scheduled']);
  });

  it('keeps the status when an edit does not send one', async () => {
    await setStatus(store, ID, 'interested', now);
    await updateEvent(store, ID, { ...input, title: 'Renamed' }, now);
    expect(await store.getEvent(ID)).toMatchObject({ title: 'Renamed', status: 'interested' });
  });

  it('hides a deleted event and restores it with its reminders', async () => {
    await deleteEvent(store, ID, now);
    expect(await store.listEvents()).toEqual([]);
    await restoreEvent(store, ID, now);
    expect(await store.listEvents()).toHaveLength(1);
    expect(states()).toEqual(['registration:scheduled', 'registration:scheduled']);
  });

  it("cannot touch another user's event", async () => {
    const other = db.forUser('u2');
    expect(await updateEvent(other, ID, { ...input, title: 'Hacked' }, now)).toMatchObject({ ok: false });
    expect(await setStatus(other, ID, 'skipped', now)).toMatchObject({ ok: false });
    expect((await store.getEvent(ID))!.title).toBe('Build Weekend');
  });
});
