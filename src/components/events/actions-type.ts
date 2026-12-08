import type { EventRecord, ReminderKind, Status } from '@/lib/domain/types';
import type { Result } from '@/lib/server/events';
import type { ReminderRow } from '@/lib/server/store';

/** What the screens need from the server. Pages pass the server actions in. */
export interface EventActions {
  createEvent(input: unknown, options: { requestId: string; allowDuplicate?: boolean }): Promise<Result>;
  updateEvent(id: string, input: unknown): Promise<Result>;
  setStatus(id: string, status: Status): Promise<Result>;
  setReminderEnabled(id: string, kind: ReminderKind, on: boolean): Promise<Result>;
  deleteEvent(id: string): Promise<Result>;
  restoreEvent(id: string): Promise<Result>;
  listEvents(): Promise<EventRecord[]>;
  listReminders(eventId: string): Promise<ReminderRow[]>;
  dismissWarning(reminderIds: string[]): Promise<void>;
}
