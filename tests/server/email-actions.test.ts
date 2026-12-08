import { beforeEach, describe, expect, it } from 'vitest';
import { applyAction, describeAction } from '@/lib/server/email-actions';
import { createEvent, deleteEvent } from '@/lib/server/events';
import { signToken } from '@/lib/server/tokens';
import { MemoryDb } from '../fakes';

const ID = '3f1b2c4d-1111-4222-8333-444455556666';
const now = new Date('2027-03-12T04:00:00Z');
let db: MemoryDb;
const token = (action: 'registered' | 'snooze', reminderId = db.reminders[0].id) =>
  signToken({ reminderId, action, exp: now.getTime() + 86_400_000 * 30 }, 's');
const apply = (t: string, at = now) => applyAction(db.admin(), t, 's', at);

beforeEach(async () => {
  db = new MemoryDb();
  await createEvent(db.forUser('u1'), { title: 'Jam', timezone: 'Asia/Kolkata', registrationClose: '2027-03-15' },
    { requestId: ID }, new Date('2027-03-01T00:00:00Z'));
  db.reminders[0].state = 'sent';
});

describe('email actions', () => {
  it('changes nothing just by opening the link', async () => {
    const before = JSON.stringify([...db.events, db.reminders]);
    expect(await describeAction(db.admin(), token('registered'), 's', now)).toEqual({ action: 'registered', title: 'Jam' });
    expect(JSON.stringify([...db.events, db.reminders])).toBe(before);
  });

  it('marks as registered, harmlessly twice', async () => {
    const message = "Nice. We'll stop the deadline reminders.";
    expect(await apply(token('registered'))).toEqual({ ok: true, message });
    expect(await apply(token('registered'))).toEqual({ ok: true, message });
    expect(db.events.get(ID)!.status).toBe('registered');
    expect(db.reminders[1].state).toBe('cancelled');
  });

  it('snoozes for 24 hours, once', async () => {
    expect(await apply(token('snooze'))).toMatchObject({ ok: true });
    await apply(token('snooze'));
    expect(db.reminders).toHaveLength(3);
    expect(db.reminders[2]).toMatchObject({ state: 'scheduled', remindAt: new Date('2027-03-13T04:00:00Z') });
  });

  it('will not snooze past the deadline', async () => {
    const result = await apply(token('snooze'), new Date('2027-03-15T00:00:00Z'));
    expect(result).toEqual({ ok: false, message: 'That would be after the deadline, so nothing was scheduled.' });
    expect(db.reminders).toHaveLength(2);
  });

  it('rejects bad links and deleted events', async () => {
    const expired = { ok: false, message: 'This link has expired.' };
    expect(await apply('nonsense')).toEqual(expired);
    expect(await apply(token('snooze', 'missing'))).toEqual(expired);
    await deleteEvent(db.forUser('u1'), ID, now);
    expect(await apply(token('snooze'))).toEqual(expired);
    expect(await describeAction(db.admin(), token('snooze'), 's', now)).toBeNull();
  });
});
