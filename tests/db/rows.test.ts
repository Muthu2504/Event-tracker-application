import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, expect, it } from 'vitest';
import {
  eventFromRow, eventToRow, reminderFromRow, reminderToRow, settingsFromRow, settingsToRow,
} from '@/lib/server/rows';
import { makeEvent } from '../fixtures';

// Proves the column names used by the Supabase store exist in the real schema.
const USER = '11111111-1111-1111-1111-111111111111';
const ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
let db: PGlite;

async function insert(table: string, row: Record<string, unknown>) {
  const columns = Object.keys(row);
  const values = columns.map((c) => (c === 'offsets' || c === 'plan' ? JSON.stringify(row[c]) : row[c]));
  const slots = columns.map((_, i) => `$${i + 1}`);
  const result = await db.query<Record<string, unknown>>(
    `insert into ${table} (${columns.join(',')}) values (${slots.join(',')}) returning *`, values,
  );
  return result.rows[0];
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql as 'select null::uuid';
    insert into auth.users values ('${USER}');`);
  for (const file of ['0001_init', '0002_emails_on', '0003_plan']) await db.exec(readFileSync(`supabase/migrations/${file}.sql`, 'utf8'));
});

it('round-trips an event, a reminder and settings', async () => {
  const event = makeEvent({
    id: ID, sourceUrl: 'https://a.com', canonicalUrl: 'https://a.com', type: 'expo', organizer: 'o', description: 'd',
    imageUrl: 'https://a.com/i.png', mode: 'hybrid', location: 'l', country: 'c', feeType: 'paid', feeAmount: 499.5,
    currency: 'INR', registrationOpen: '2027-01-01', registrationClose: '2027-03-14T18:00',
    submissionDeadline: '2027-03-20', resultDate: '2027-04-01', eventStart: '2027-03-25', eventEnd: '2027-03-26',
    status: 'interested', tags: ['ux', 'a,b'], notes: 'n', disabledReminders: ['submission'],
    plan: [{ text: 'Concept', by: '2027-03-16', done: true }],
  });
  expect(eventFromRow(await insert('events', { ...eventToRow(event), user_id: USER }))).toEqual(event);

  const planned = {
    key: 'k', kind: 'registration' as const,
    remindAt: new Date('2027-03-12T03:30:00Z'), deadlineAt: new Date('2027-03-14T12:30:00Z'),
  };
  const row = await insert('reminders', reminderToRow(planned, ID, USER));
  expect(reminderFromRow(row)).toMatchObject({
    ...planned, eventId: ID, userId: USER, state: 'scheduled', attempts: 0, sentAt: null,
  });

  const settings = {
    timezone: 'UTC', sendTime: '08:30', offsets: { registration: [3], submission: [], event_start: [1] },
    feedToken: 't', lastTimerRun: null, emailsOn: true,
  };
  expect(settingsFromRow(await insert('settings', { ...settingsToRow(settings), user_id: USER }))).toEqual(settings);
});

it('maps only the fields present in a patch', () => {
  expect(eventToRow({ status: 'skipped', feeAmount: null })).toEqual({ status: 'skipped', fee_amount: null });
});
