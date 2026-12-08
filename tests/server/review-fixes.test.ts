import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, planReminders } from '@/lib/domain/reminders';
import { dispatchDue, getWarning } from '@/lib/server/dispatch';
import { applyAction } from '@/lib/server/email-actions';
import { createEvent, updateEvent } from '@/lib/server/events';
import { ensureSettings } from '@/lib/server/settings';
import { supabaseAdminStore } from '@/lib/server/supabase-store';
import { signToken } from '@/lib/server/tokens';
import { MemoryDb } from '../fakes';
import { makeEvent } from '../fixtures';

const ID = '3f1b2c4d-1111-4222-8333-444455556666';
const created = new Date('2027-03-01T00:00:00Z');
const due = new Date('2027-03-12T03:35:00Z');
const config = { appUrl: 'https://app.test', secret: 's' };
const input = { title: 'Jam', timezone: 'Asia/Kolkata', registrationClose: '2027-03-15' };

let db: MemoryDb;
beforeEach(async () => {
  db = new MemoryDb();
  await ensureSettings(db.forUser('u1'), 'Asia/Kolkata');
  await createEvent(db.forUser('u1'), input, { requestId: ID }, created);
});

describe('timer health', () => {
  it('does not record a run when claiming reminders fails', async () => {
    const admin = { ...db.admin(), claimDue: async () => { throw new Error('rpc missing'); } };
    await expect(dispatchDue(admin, async () => {}, due, config)).rejects.toThrow('rpc missing');
    expect((await getWarning(db.forUser('u1'), due))?.message).toMatch(/not running/);
  });

  it('still sends when cleanup fails', async () => {
    const admin = { ...db.admin(), purgeDeleted: async () => { throw new Error('purge failed'); } };
    expect(await dispatchDue(admin, async () => {}, due, config)).toEqual({ sent: 1, failed: 0 });
  });
});

describe('idempotency key', () => {
  async function attempt(at: Date) {
    let seen = { key: '', html: '' };
    db.reminders[0].state = 'scheduled';
    await dispatchDue(db.admin(), async (mail, key) => {
      seen = { key, html: mail.html };
      throw new Error('down');
    }, at, config);
    return seen;
  }

  it('is the same for an identical retry, even for an event with no end date', async () => {
    const first = await attempt(due);
    const second = await attempt(new Date('2027-03-12T03:40:00Z'));
    expect(second).toEqual(first);
    expect(first.key.startsWith(`${db.reminders[0].id}-`)).toBe(true);
  });

  it('changes when the email changes, so a retry is never refused as a mismatch', async () => {
    const first = await attempt(due);
    const nextDay = await attempt(new Date('2027-03-13T03:40:00Z'));
    expect(nextDay.key).not.toBe(first.key);
  });
});

describe('snooze', () => {
  const now = new Date('2027-03-12T04:00:00Z');
  const press = (at: Date) =>
    applyAction(db.admin(), signToken({ reminderId: db.reminders[0].id, action: 'snooze', exp: at.getTime() + 1000 }, 's'), 's', at);
  const waiting = () => db.reminders.filter((r) => r.key.includes(':snooze:') && r.state === 'scheduled');

  it('schedules again once the earlier snooze has been sent', async () => {
    db.reminders[0].state = 'sent';
    await press(now);
    waiting()[0].state = 'sent';
    expect(await press(new Date('2027-03-13T05:00:00Z'))).toMatchObject({ ok: true });
    expect(waiting()).toHaveLength(1);
  });
});

describe('save message', () => {
  it('does not promise a reminder that was already sent', async () => {
    const late = new Date('2027-03-14T00:00:00Z');
    const id = '3f1b2c4d-1111-4222-8333-444455556667';
    await createEvent(db.forUser('u1'), input, { requestId: id }, late);
    db.reminders.find((r) => r.eventId === id)!.state = 'sent';
    const result = await updateEvent(db.forUser('u1'), id, { ...input, notes: 'hi' }, late);
    expect(result).toMatchObject({ message: 'Saved. No reminders will be sent.' });
  });

  it('says so when the event saved but its reminders did not', async () => {
    const store = db.forUser('u1');
    store.applyReminderDiff = async () => { throw new Error('network'); };
    const id = '3f1b2c4d-1111-4222-8333-444455556668';
    expect(await createEvent(store, input, { requestId: id }, created)).toEqual({
      ok: false, message: 'Saved, but reminders could not be set. Save again.',
    });
    expect(await store.getEvent(id)).not.toBeNull();
  });
});

it('does not add a second email while the first is being sent', () => {
  const event = makeEvent({ registrationClose: '2027-03-15' });
  const first = planReminders(event, DEFAULT_SETTINGS, [], created);
  const existing = first.map((r, i) => ({ ...r, id: `r${i}`, state: i === 0 ? ('sending' as const) : ('scheduled' as const) }));
  const during = planReminders(event, DEFAULT_SETTINGS, existing, due);
  expect(during.some((r) => r.key.includes(':now:'))).toBe(false);
});

it('reschedules existing events when settings are first created', async () => {
  const fresh = new MemoryDb();
  await createEvent(fresh.forUser('u1'), input, { requestId: ID }, created);
  await ensureSettings(fresh.forUser('u1'), 'Europe/London', created);
  expect(fresh.reminders[0].remindAt.toISOString()).toBe('2027-03-12T09:00:00.000Z');
});

it('shows a missed reminder again even if its earlier failure was dismissed', async () => {
  const updates: Record<string, unknown>[] = [];
  const client = {
    from: () => ({
      update: (values: Record<string, unknown>) => {
        updates.push(values);
        return { eq: async () => ({ data: null, error: null }) };
      },
    }),
  };
  await supabaseAdminStore(client as never).markState(ID, 'missed');
  expect(updates).toEqual([{ state: 'missed', acknowledged_at: null }]);

  db.reminders[0].acknowledgedAt = due;
  await db.admin().markState(db.reminders[0].id, 'missed');
  expect(await db.forUser('u1').listProblemReminders()).toHaveLength(1);
});
