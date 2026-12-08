import { randomBytes } from 'node:crypto';
import { IANAZone } from 'luxon';
import { z } from 'zod';
import { DEFAULT_SETTINGS } from '@/lib/domain/reminders';
import { timezoneSchema } from '@/lib/domain/schema';
import { fieldErrors, syncReminders } from './events';
import type { Store, UserSettings } from './store';

const newToken = () => randomBytes(32).toString('base64url');

const offsets = z
  .array(z.number().int('Use whole days.').min(0, 'Use 0 to 60 days.').max(60, 'Use 0 to 60 days.'))
  .max(5, 'Use five reminders at most.')
  .transform((days) => [...new Set(days)].sort((a, b) => b - a));

const settingsSchema = z.object({
  timezone: timezoneSchema,
  sendTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time such as 09:00.'),
  offsets: z.object({ registration: offsets, submission: offsets, event_start: offsets }),
});

export async function ensureSettings(
  store: Store, browserTimezone: string, now: Date = new Date(),
): Promise<UserSettings> {
  const existing = await store.getSettings();
  if (existing) return existing;
  const settings: UserSettings = {
    ...DEFAULT_SETTINGS,
    timezone: IANAZone.isValidZone(browserTimezone) ? browserTimezone : DEFAULT_SETTINGS.timezone,
    feedToken: newToken(),
    lastTimerRun: null,
  };
  await store.saveSettings(settings);
  // Events saved before this row existed were planned with the default timezone.
  for (const event of await store.listEvents()) await syncReminders(store, event.id, now);
  return settings;
}

export async function updateSettings(
  store: Store, raw: unknown, now: Date,
): Promise<{ ok: true } | { ok: false; errors: Record<string, string> }> {
  const parsed = settingsSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  const current = await ensureSettings(store, parsed.data.timezone, now);
  await store.saveSettings({ ...current, ...parsed.data });
  for (const event of await store.listEvents()) await syncReminders(store, event.id, now);
  return { ok: true };
}

export async function regenerateFeedToken(store: Store): Promise<string> {
  const current = await ensureSettings(store, DEFAULT_SETTINGS.timezone);
  const feedToken = newToken();
  await store.saveSettings({ ...current, feedToken });
  return feedToken;
}
