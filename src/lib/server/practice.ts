import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { DateTime } from 'luxon';
import { DEFAULT_SETTINGS, planReminders } from '@/lib/domain/reminders';
import type { EventRecord } from '@/lib/domain/types';
import { env, supabaseConfigured } from './env';
import { MemoryDb } from './memory-store';
import type { AdminStore, Store } from './store';

export const PRACTICE_USER = 'practice';

/** Sample data on this computer, used until Supabase is set up. Never in production. */
export const isPractice = () => process.env.NODE_ENV !== 'production' && !supabaseConfigured();

export const signingSecret = () =>
  isPractice() ? process.env.ACTION_SIGNING_SECRET || 'practice-only-secret' : env('ACTION_SIGNING_SECRET');

const DATE_KEYS = new Set(['remindAt', 'deadlineAt', 'sentAt', 'acknowledgedAt', 'deletedAt', 'lastTimerRun']);

function seed(db: MemoryDb, now: Date) {
  const day = (offset: number, time?: string) => {
    const date = DateTime.fromJSDate(now, { zone: DEFAULT_SETTINGS.timezone }).plus({ days: offset }).toFormat('yyyy-MM-dd');
    return time ? `${date}T${time}` : date;
  };
  const soon = DateTime.fromJSDate(now, { zone: DEFAULT_SETTINGS.timezone }).plus({ hours: 6 }).toFormat("yyyy-MM-dd'T'HH:mm");

  const samples: Partial<EventRecord>[] = [
    {
      title: 'Accessible Cities Designathon', type: 'designathon', organizer: 'Studio North', mode: 'online',
      feeType: 'free', status: 'interested', sourceUrl: 'https://example.com/accessible-cities',
      registrationClose: day(2), eventStart: day(8), eventEnd: day(10), submissionDeadline: day(10, '18:00'),
      description: 'A 48 hour challenge on wayfinding for public transport. Teams of up to four.', tags: ['ux', 'civic'],
    },
    {
      title: 'Open Data Build Weekend', type: 'hackathon', organizer: 'Civic Lab', mode: 'offline', location: 'Chennai',
      country: 'India', feeType: 'paid', feeAmount: 499, currency: 'INR', sourceUrl: 'https://example.com/open-data',
      registrationClose: soon, eventStart: day(12), eventEnd: day(13),
    },
    {
      title: 'Product Craft Summit', type: 'conference', organizer: 'Craft Collective', mode: 'hybrid', location: 'Bengaluru',
      country: 'India', feeType: 'paid', feeAmount: 2500, currency: 'INR', sourceUrl: 'https://example.com/craft-summit',
      registrationClose: day(30), eventStart: day(45),
    },
    {
      title: 'Motion Basics Workshop', type: 'workshop', organizer: 'Frame School', mode: 'online', feeType: 'paid',
      feeAmount: 799, currency: 'INR', sourceUrl: 'https://example.com/motion', registrationClose: day(9), eventStart: day(15, '10:00'),
    },
    { title: 'Design Systems Meetup', type: 'meetup', organizer: 'Local Circle', mode: 'offline', location: 'Coimbatore', feeType: 'free', eventStart: day(20) },
    {
      title: 'City Makers Expo', type: 'expo', organizer: 'Makers Guild', mode: 'offline', location: 'Hyderabad', status: 'registered',
      sourceUrl: 'https://example.com/makers', eventStart: day(-1), eventEnd: day(1),
    },
    {
      title: 'Student Poster Competition', type: 'competition', organizer: 'Type Society', status: 'attended',
      sourceUrl: 'https://example.com/posters', registrationClose: day(-70), eventStart: day(-60), notes: 'Made the shortlist.',
    },
  ];

  const settings = { ...DEFAULT_SETTINGS, feedToken: randomBytes(32).toString('base64url'), lastTimerRun: now, emailsOn: true };
  db.settings.set(PRACTICE_USER, settings);

  for (const [i, sample] of samples.entries()) {
    const event: EventRecord = {
      sourceUrl: null, canonicalUrl: null, type: null, organizer: null, description: null, imageUrl: null, mode: null,
      location: null, country: null, feeType: null, feeAmount: null, currency: null, timezone: DEFAULT_SETTINGS.timezone,
      registrationOpen: null, registrationClose: null, submissionDeadline: null, resultDate: null, eventStart: null,
      eventEnd: null, status: 'saved', tags: [], notes: null, disabledReminders: [], title: '',
      ...sample,
      id: randomUUID(),
      createdAt: new Date(now.getTime() - i * 60_000).toISOString(),
    };
    event.canonicalUrl = event.sourceUrl;
    db.events.set(event.id, { ...event, userId: PRACTICE_USER, deletedAt: null });
    for (const planned of planReminders(event, settings, [], now)) {
      db.reminders.push({
        ...planned, id: randomUUID(), userId: PRACTICE_USER, eventId: event.id, state: 'scheduled',
        attempts: 0, lastError: null, sentAt: null, acknowledgedAt: null,
      });
    }
  }
}

function write(path: string, db: MemoryDb) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({ events: [...db.events], reminders: db.reminders, settings: [...db.settings] }));
}

/** Loads the practice file (creating it with samples) and saves after every change. */
export function openPracticeDb(path = join(process.cwd(), '.data', 'practice.json'), now = new Date()) {
  const db = new MemoryDb();
  if (existsSync(path)) {
    const data = JSON.parse(readFileSync(path, 'utf8'), (key, value) =>
      DATE_KEYS.has(key) && typeof value === 'string' ? new Date(value) : value,
    );
    db.events = new Map(data.events);
    db.reminders = data.reminders;
    db.settings = new Map(data.settings);
  } else {
    seed(db, now);
    write(path, db);
  }

  const saving = <T extends object>(target: T): T =>
    Object.fromEntries(
      Object.entries(target).map(([name, fn]) => [
        name,
        /^(get|list|find|lastSent|forUser|emailOf)/.test(name)
          ? fn
          : async (...args: unknown[]) => {
              const result = await (fn as (...a: unknown[]) => unknown)(...args);
              write(path, db);
              return result;
            },
      ]),
    ) as T;

  const forUser = (userId: string): Store => saving(db.forUser(userId));
  return {
    reminders: db.reminders,
    forUser,
    admin: (): AdminStore => ({ ...saving(db.admin()), forUser }),
  };
}
