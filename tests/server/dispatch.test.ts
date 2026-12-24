import { beforeEach, describe, expect, it } from 'vitest';
import { dispatchDue, systemWarning } from '@/lib/server/dispatch';
import { createEvent, deleteEvent } from '@/lib/server/events';
import { ensureSettings, setEmailsOn } from '@/lib/server/settings';
import { MemoryDb } from '../fakes';

const ID = '3f1b2c4d-1111-4222-8333-444455556666';
const created = new Date('2027-03-01T00:00:00Z');
const due = new Date('2027-03-12T03:35:00Z');
const config = { appUrl: 'https://app.test', secret: 's' };

let db: MemoryDb;
let sent: { subject: string; key: string }[];
let sentTo: string[];
let fail: boolean;
const send = async (mail: { subject: string }, key: string, to: string) => {
  if (fail) throw new Error('Resend is down');
  sent.push({ subject: mail.subject, key });
  sentTo.push(to);
};
const run = (at: Date) => dispatchDue(db.admin(), send, at, config);

beforeEach(async () => {
  db = new MemoryDb();
  sent = [];
  sentTo = [];
  fail = false;
  await ensureSettings(db.forUser('u1'), 'Asia/Kolkata');
  await createEvent(db.forUser('u1'), { title: 'Jam', timezone: 'Asia/Kolkata', registrationClose: '2027-03-15' },
    { requestId: ID }, created);
});

describe('dispatchDue', () => {
  it('writes to each person at their own address', async () => {
    await ensureSettings(db.forUser('u2'), 'Asia/Kolkata');
    await createEvent(db.forUser('u2'), { title: 'Expo', timezone: 'Asia/Kolkata', registrationClose: '2027-03-15' },
      { requestId: ID.replace('3f', '4f') }, created);
    await run(due);
    expect(sent.map((m, i) => `${m.subject.split(': ')[1]} ${sentTo[i]}`).sort()).toEqual(['Expo u2@example.com', 'Jam u1@example.com']);
  });

  it('sends a due reminder once and records the run', async () => {
    expect(await run(due)).toEqual({ sent: 1, failed: 0 });
    expect(await run(due)).toEqual({ sent: 0, failed: 0 });
    expect(sent).toEqual([
      { subject: 'Registration closes in 3 days: Jam', key: expect.stringMatching(`^${db.reminders[0].id}-`) },
    ]);
    expect(db.settings.get('u1')!.lastTimerRun).toEqual(due);
  });

  it('retries a failed send on the next run', async () => {
    fail = true;
    expect(await run(due)).toEqual({ sent: 0, failed: 1 });
    expect(db.reminders[0]).toMatchObject({ state: 'scheduled', lastError: 'Resend is down', attempts: 1 });
    fail = false;
    expect(await run(due)).toEqual({ sent: 1, failed: 0 });
  });

  it('marks an unsent reminder missed after its deadline', async () => {
    expect(await run(new Date('2027-03-16T00:00:00Z'))).toEqual({ sent: 0, failed: 0 });
    expect(db.reminders.map((r) => r.state)).toEqual(['missed', 'missed']);
    expect(sent).toEqual([]);
  });

  it('holds a second email back for 6 hours', async () => {
    db.reminders[1].remindAt = due;
    expect(await run(due)).toEqual({ sent: 1, failed: 0 });
    expect(db.reminders[1]).toMatchObject({ state: 'scheduled', remindAt: new Date('2027-03-12T09:35:00Z') });
  });

  it('drops the second email if waiting would pass the deadline', async () => {
    const late = new Date('2027-03-15T15:00:00Z'); // under 6 hours before the deadline
    db.reminders[0].remindAt = late;
    db.reminders[1].remindAt = late;
    await run(late);
    expect(db.reminders.map((r) => r.state)).toEqual(['sent', 'cancelled']);
  });

  it('skips deleted events and purges them a day later', async () => {
    await deleteEvent(db.forUser('u1'), ID, created);
    expect(await run(new Date('2027-03-01T01:00:00Z'))).toEqual({ sent: 0, failed: 0 });
    expect(db.events.size).toBe(1);
    await run(due);
    expect(sent).toEqual([]);
    expect(db.events.size).toBe(0);
  });

  it('sends nothing while emails are switched off, and picks up again after', async () => {
    const store = db.forUser('u1');
    await setEmailsOn(store, false, created);
    expect(await run(due)).toEqual({ sent: 0, failed: 0 });
    expect(sent).toEqual([]);
    await setEmailsOn(store, true, due);
    await run(new Date('2027-03-15T04:00:00Z'));
    expect(sent.map((m) => m.subject)).toEqual([expect.stringMatching(/Jam$/)]);
  });

  it('does not send for a status that no longer applies', async () => {
    db.events.get(ID)!.status = 'registered';
    await run(due);
    expect(sent).toEqual([]);
    expect(db.reminders[0].state).toBe('cancelled');
  });
});

describe('systemWarning', () => {
  const now = new Date('2027-03-12T04:00:00Z');
  const recent = new Date('2027-03-12T03:55:00Z');
  it('is quiet when all is well', () => {
    expect(systemWarning(recent, [], now)).toBeNull();
  });
  it('names a reminder that failed', () => {
    expect(systemWarning(recent, [{ title: 'Jam' }], now)).toBe("A reminder for Jam didn't send.");
    expect(systemWarning(recent, [{ title: 'a' }, { title: 'b' }], now)).toBe("2 reminders didn't send.");
  });
  it('reports a stopped timer', () => {
    expect(systemWarning(new Date('2027-03-12T03:00:00Z'), [], now)).toMatch(/not running/);
    expect(systemWarning(null, [], now)).toMatch(/not running/);
  });
});
