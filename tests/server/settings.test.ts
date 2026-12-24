import { beforeEach, describe, expect, it } from 'vitest';
import { createEvent } from '@/lib/server/events';
import { ensureSettings, regenerateFeedToken, setEmailsOn, updateSettings } from '@/lib/server/settings';
import { MemoryDb } from '../fakes';

const now = new Date('2027-03-01T00:00:00Z');
const form = { timezone: 'Europe/London', sendTime: '09:00', offsets: { registration: [1, 3, 3], submission: [2], event_start: [1] } };

let db: MemoryDb;
beforeEach(async () => {
  db = new MemoryDb();
  await ensureSettings(db.forUser('u1'), 'Asia/Kolkata');
  await createEvent(db.forUser('u1'), { title: 'x', timezone: 'Asia/Kolkata', registrationClose: '2027-03-15' },
    { requestId: '3f1b2c4d-1111-4222-8333-444455556666' }, now);
});

describe('settings', () => {
  it('starts from the browser timezone, falling back to the default', async () => {
    expect((await ensureSettings(db.forUser('u2'), 'Europe/Paris')).timezone).toBe('Europe/Paris');
    expect((await ensureSettings(db.forUser('u3'), 'nonsense')).timezone).toBe('Asia/Kolkata');
  });

  it('reschedules unsent reminders only', async () => {
    db.reminders[0].state = 'sent';
    const sentAt = db.reminders[0].remindAt.toISOString();
    expect(await updateSettings(db.forUser('u1'), form, now)).toMatchObject({ ok: true });
    expect(db.reminders).toHaveLength(2);
    expect(db.reminders[0].remindAt.toISOString()).toBe(sentAt);
    expect(db.reminders[1].remindAt.toISOString()).toBe('2027-03-14T09:00:00.000Z');
    expect((await db.forUser('u1').getSettings())!.offsets.registration).toEqual([3, 1]);
  });

  it.each([[[-1]], [[61]], [[1.5]]])('rejects offsets %j', async (registration) => {
    const bad = { ...form, offsets: { ...form.offsets, registration } };
    expect(await updateSettings(db.forUser('u1'), bad, now)).toMatchObject({ ok: false });
  });

  it('rejects a bad send time', async () => {
    expect(await updateSettings(db.forUser('u1'), { ...form, sendTime: '25:00' }, now)).toMatchObject({ ok: false });
  });

  it('keeps the email switch out of every other save', async () => {
    const store = db.forUser('u1');
    await setEmailsOn(store, false, now);
    await updateSettings(store, form, now);
    expect((await store.getSettings())!.emailsOn).toBe(false);
    expect(await setEmailsOn(store, true, now)).toEqual({ ok: true });
    expect((await store.getSettings())!.emailsOn).toBe(true);
  });

  it('says so, and changes nothing, when the switch cannot be saved', async () => {
    const store = { ...db.forUser('u1'), setEmailsOn: async () => { throw new Error('no such column'); } };
    expect(await setEmailsOn(store, false, now)).toMatchObject({ ok: false });
    expect((await store.getSettings())!.emailsOn).toBe(true);
  });

  it('replaces the feed token', async () => {
    const before = (await db.forUser('u1').getSettings())!.feedToken;
    const after = await regenerateFeedToken(db.forUser('u1'));
    expect(before).toHaveLength(43); // 32 random bytes, base64url
    expect(after).not.toBe(before);
    expect(await db.admin().findUserByFeedToken(before)).toBeNull();
    expect(await db.admin().findUserByFeedToken(after)).toBe('u1');
  });
});
