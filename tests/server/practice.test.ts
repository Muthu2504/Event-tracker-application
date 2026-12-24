import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { isPractice, openPracticeDb, PRACTICE_USER } from '@/lib/server/practice';

const file = () => join(mkdtempSync(join(tmpdir(), 'pinned-')), 'practice.json');
const now = new Date('2027-03-12T04:30:00Z');

describe('practice mode', () => {
  it('is never on in production or once Supabase is configured', () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NODE_ENV', 'development');
    expect(isPractice()).toBe(true);
    vi.stubEnv('NODE_ENV', 'production');
    expect(isPractice()).toBe(false);
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://x.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'k');
    expect(isPractice()).toBe(false);
    vi.unstubAllEnvs();
  });

  it('starts with sample events in several states', async () => {
    const events = await openPracticeDb(file(), now).forUser(PRACTICE_USER).listEvents();
    const open = events.filter((e) => e.status !== 'registered' && e.status !== 'skipped' && e.status !== 'attended');
    expect(events.length).toBeGreaterThanOrEqual(5);
    expect(open.length).toBeGreaterThanOrEqual(4);
    expect(events.filter((e) => e.status === 'registered')).toHaveLength(1);
    expect(events.some((e) => !e.sourceUrl)).toBe(true);
  });

  it('keeps changes between openings, with dates intact', async () => {
    const path = file();
    const store = openPracticeDb(path, now).forUser(PRACTICE_USER);
    const [first] = await store.listEvents();
    await store.updateEvent(first.id, { title: 'Renamed' });
    const again = openPracticeDb(path, now);
    expect((await again.forUser(PRACTICE_USER).getEvent(first.id))!.title).toBe('Renamed');
    expect(again.reminders[0].remindAt).toBeInstanceOf(Date);
  });
});
