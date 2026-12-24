import type { EventRecord, PlanStep, ReminderKind, Status } from '@/lib/domain/types';
import type { Result } from '@/lib/server/events';
import type { LinkResult } from '@/lib/server/link-reader';
import type { PosterMode, PosterResult } from '@/lib/server/poster-reader';
import type { Outcome } from '@/lib/server/reminders';
import type { ReminderRow } from '@/lib/server/store';

/** What the screens need from the server. Pages pass the server actions in. */
export interface EventActions {
  createEvent(input: unknown, options: { requestId: string; allowDuplicate?: boolean }): Promise<Result>;
  updateEvent(id: string, input: unknown): Promise<Result>;
  setStatus(id: string, status: Status): Promise<Result>;
  setReminderEnabled(id: string, kind: ReminderKind, on: boolean): Promise<Result>;
  addReminder(eventId: string, input: { kind: ReminderKind; at: string }): Promise<Outcome>;
  setReminderOn(reminderId: string, on: boolean): Promise<Outcome>;
  savePlan(id: string, steps: PlanStep[]): Promise<Result>;
  deleteEvent(id: string): Promise<Result>;
  restoreEvent(id: string): Promise<Result>;
  readLink(link: string): Promise<LinkResult>;
  readPoster(form: FormData): Promise<PosterResult>;
  /** Whether posters can be read, and by what. */
  posters: PosterMode;
  listEvents(): Promise<EventRecord[]>;
  listReminders(eventId: string): Promise<ReminderRow[]>;
  dismissWarning(reminderIds: string[]): Promise<void>;
}
