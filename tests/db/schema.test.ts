import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const EVENT = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

// The parts of Supabase the migration relies on.
const SUPABASE_STUB = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth, public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
`;

let db: PGlite;

async function as(role: 'authenticated' | 'anon' | 'service_role', user: string | null, sql: string) {
  await db.exec(`set role ${role}; set request.jwt.claim.sub = '${user ?? ''}';`);
  try {
    return await db.query<Record<string, unknown>>(sql);
  } finally {
    await db.exec('reset role');
  }
}
const claim = (now = '2027-03-12T04:00:00Z') =>
  as('service_role', null, `select key from claim_due_reminders('${now}', 10)`);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  await db.exec(readFileSync('supabase/migrations/0001_init.sql', 'utf8'));
  await db.exec(`insert into auth.users values ('${A}'), ('${B}')`);
});

beforeEach(async () => {
  await db.exec(`
    delete from events; delete from settings;
    insert into events (id, user_id, title, timezone) values ('${EVENT}', '${A}', 'Mine', 'Asia/Kolkata');
    insert into reminders (event_id, user_id, key, kind, remind_at, deadline_at)
      values ('${EVENT}', '${A}', 'k1', 'registration', '2027-03-12T03:30:00Z', '2027-03-15T18:29:00Z');
    insert into settings (user_id, feed_token) values ('${A}', 'token-a');
  `);
});

describe('row level security', () => {
  it.each(['events', 'reminders', 'settings'])('hides %s from other users', async (table) => {
    expect((await as('authenticated', A, `select * from ${table}`)).rows).toHaveLength(1);
    expect((await as('authenticated', B, `select * from ${table}`)).rows).toHaveLength(0);
    expect((await as('authenticated', B, `delete from ${table} returning *`)).rows).toHaveLength(0);
    expect((await as('authenticated', B, `update ${table} set user_id = user_id returning *`)).rows).toHaveLength(0);
  });
  it.each(['events', 'reminders', 'settings'])('gives anon nothing from %s', async (table) => {
    await expect(as('anon', null, `select * from ${table}`)).rejects.toThrow(/permission denied/);
  });
  it('stops a user creating rows for someone else', async () => {
    await expect(
      as('authenticated', B, `insert into events (user_id, title, timezone) values ('${A}', 'x', 'UTC')`),
    ).rejects.toThrow(/row-level security/);
    await expect(
      as('authenticated', B, `insert into reminders (event_id, user_id, key, kind, remind_at, deadline_at)
        values ('${EVENT}', '${B}', 'k2', 'registration', now(), now())`),
    ).rejects.toThrow(/foreign key/);
  });
});

describe('claim_due_reminders', () => {
  it('hands out a due reminder once', async () => {
    expect((await claim()).rows).toEqual([{ key: 'k1' }]);
    expect((await claim()).rows).toEqual([]);
  });
  it('ignores reminders that are not due', async () => {
    expect((await claim('2027-03-12T03:00:00Z')).rows).toEqual([]);
  });
  it('reclaims a send that stalled for over 10 minutes', async () => {
    await claim();
    expect((await claim('2027-03-12T04:09:00Z')).rows).toEqual([]);
    expect((await claim('2027-03-12T04:11:00Z')).rows).toEqual([{ key: 'k1' }]);
  });
  it('never hands out a reminder that was switched off', async () => {
    await db.exec(`update reminders set state = 'off'`);
    expect((await claim()).rows).toEqual([]);
  });
  it('ignores deleted events', async () => {
    await db.exec(`update events set deleted_at = now()`);
    expect((await claim()).rows).toEqual([]);
  });
  it('can only be run by the service role', async () => {
    await expect(as('authenticated', A, `select * from claim_due_reminders(now(), 1)`)).rejects.toThrow(/permission denied/);
  });
});
