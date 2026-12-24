import { DateTime } from 'luxon';
import { z } from 'zod';
import {
  DEFAULT_SETTINGS, deadlineOf, diffReminders, matters, planReminders, type PlannedReminder,
} from '@/lib/domain/reminders';
import { eventEndInstant } from '@/lib/domain/dates';
import { eventInputSchema, type EventInput } from '@/lib/domain/schema';
import { MAX_STEPS } from '@/lib/domain/plan';
import { REMINDER_KINDS, STATUSES, type EventRecord } from '@/lib/domain/types';
import { canonicalizeUrl } from '@/lib/domain/url';
import type { Store } from './store';

export type Result =
  | { ok: true; id: string; message: string }
  | { ok: false; errors?: Record<string, string>; duplicateId?: string; message?: string };

const notFound: Result = { ok: false, message: 'That event no longer exists.' };

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) errors[issue.path.join('.') || 'form'] ??= issue.message;
  return errors;
}

export async function syncReminders(store: Store, eventId: string, now: Date): Promise<PlannedReminder[]> {
  const event = await store.getEvent(eventId);
  if (!event) return [];
  const settings = (await store.getSettings()) ?? DEFAULT_SETTINGS;
  const existing = await store.listReminders(eventId);
  const planned = planReminders(event, settings, existing, now);
  await store.applyReminderDiff(eventId, diffReminders(planned, existing, now));
  // Only what is still to come: sent and missed reminders are not promised again.
  const done = new Set(existing.filter((r) => r.state === 'sent' || r.state === 'missed').map((r) => r.key));
  return planned.filter((p) => !done.has(p.key));
}

const PASSED = {
  registration: 'the closing date has passed',
  submission: 'the submission date has passed',
  event_start: 'it has already started',
};

/** Why nothing will be emailed, when there is one clear reason. */
function whyNone(event: EventRecord, now: Date): string | undefined {
  const dates = REMINDER_KINDS.map((kind) => ({ kind, at: deadlineOf(kind, event) })).filter((d) => d.at);
  if (!dates.length) return 'it has no dates yet';
  const count = dates.filter((d) => matters(d.kind, event));
  if (!count.length) return undefined;
  const ahead = count.filter((d) => d.at! > now);
  const end = eventEndInstant(event);
  if (!ahead.length && end && end <= now) return 'the event is already over';
  if (!ahead.length) return count.length === 1 ? PASSED[count[0].kind] : 'its dates have passed';
  return ahead.every((d) => event.disabledReminders.includes(d.kind)) ? 'they are switched off for this event' : undefined;
}

async function savedMessage(store: Store, id: string, planned: PlannedReminder[], now: Date): Promise<string> {
  const zone = ((await store.getSettings()) ?? DEFAULT_SETTINGS).timezone;
  const days = [
    ...new Set(planned.map((p) => DateTime.fromJSDate(p.remindAt, { zone }).setLocale('en-US').toFormat('d LLL'))),
  ];
  if (days.length === 0) {
    const event = await store.getEvent(id);
    const why = event && whyNone(event, now);
    return why ? `Saved. No reminders, because ${why}.` : 'Saved. No reminders will be sent.';
  }
  const list = days.length === 1 ? days[0] : `${days.slice(0, -1).join(', ')} and ${days.at(-1)}`;
  return `Saved. ${days.length === 1 ? 'Reminder' : 'Reminders'} set for ${list}.`;
}

const withCanonicalUrl = (input: EventInput) => ({
  ...input,
  canonicalUrl: input.sourceUrl ? canonicalizeUrl(input.sourceUrl) : null,
});

async function saved(store: Store, id: string, now: Date): Promise<Result> {
  try {
    const planned = await syncReminders(store, id, now);
    return { ok: true, id, message: await savedMessage(store, id, planned, now) };
  } catch (error) {
    console.error('Could not plan reminders:', error);
    return { ok: false, message: 'Saved, but reminders could not be set. Save again.' };
  }
}

export async function createEvent(
  store: Store,
  raw: unknown,
  options: { requestId: string; allowDuplicate?: boolean },
  now: Date,
): Promise<Result> {
  const id = z.uuid().safeParse(options.requestId);
  if (!id.success) return { ok: false, message: 'Reload the page and try again.' };
  const parsed = eventInputSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const input = withCanonicalUrl(parsed.data);
  if (input.canonicalUrl && !options.allowDuplicate) {
    const twin = (await store.listEvents()).find((e) => e.canonicalUrl === input.canonicalUrl && e.id !== id.data);
    if (twin) return { ok: false, duplicateId: twin.id };
  }

  const event: EventRecord = { ...input, id: id.data, disabledReminders: [], createdAt: now.toISOString() };
  // The form's id is the event id, so a resubmit updates instead of adding a second event.
  if (!(await store.insertEvent(event))) await store.updateEvent(id.data, input);
  return saved(store, id.data, now);
}

export async function updateEvent(store: Store, id: string, raw: unknown, now: Date): Promise<Result> {
  const current = await store.getEvent(id);
  if (!current) return notFound;
  const parsed = eventInputSchema.safeParse({ status: current.status, ...(raw as object) });
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };
  await store.updateEvent(id, withCanonicalUrl(parsed.data));
  return saved(store, id, now);
}

export async function setStatus(store: Store, id: string, status: unknown, now: Date): Promise<Result> {
  const parsed = z.enum(STATUSES).safeParse(status);
  if (!parsed.success) return { ok: false, message: 'Unknown status.' };
  if (!(await store.getEvent(id))) return notFound;
  await store.updateEvent(id, { status: parsed.data });
  return saved(store, id, now);
}

export async function setReminderEnabled(
  store: Store, id: string, kind: unknown, on: boolean, now: Date,
): Promise<Result> {
  const parsed = z.enum(REMINDER_KINDS).safeParse(kind);
  if (!parsed.success) return { ok: false, message: 'Unknown reminder.' };
  const event = await store.getEvent(id);
  if (!event) return notFound;
  const others = event.disabledReminders.filter((k) => k !== parsed.data);
  await store.updateEvent(id, { disabledReminders: on ? others : [...others, parsed.data] });
  return saved(store, id, now);
}

const planSchema = z.array(z.object({
  text: z.string().trim().min(1).max(80), by: z.iso.date(), done: z.boolean(),
})).max(MAX_STEPS);

export async function savePlan(store: Store, id: string, raw: unknown): Promise<Result> {
  const parsed = planSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, message: 'Check the steps. Each needs a few words and a date.' };
  if (!(await store.getEvent(id))) return notFound;
  await store.updateEvent(id, { plan: parsed.data });
  return { ok: true, id, message: 'Plan saved.' };
}

export async function deleteEvent(store: Store, id: string, now: Date): Promise<Result> {
  if (!(await store.getEvent(id))) return notFound;
  await store.softDelete(id, now); // reminders stay, but deleted events are never claimed
  return { ok: true, id, message: 'Event deleted.' };
}

export async function restoreEvent(store: Store, id: string, now: Date): Promise<Result> {
  await store.restore(id);
  if (!(await store.getEvent(id))) return notFound;
  return saved(store, id, now);
}
