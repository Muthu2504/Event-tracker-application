import type { ExistingReminder, ReminderDiff, ReminderSettings, ReminderState } from '@/lib/domain/reminders';
import type { EventRecord } from '@/lib/domain/types';

export interface ReminderRow extends ExistingReminder {
  userId: string;
  eventId: string;
  attempts: number;
  lastError: string | null;
  sentAt: Date | null;
  acknowledgedAt: Date | null;
}

export interface UserSettings extends ReminderSettings {
  feedToken: string;
  lastTimerRun: Date | null;
  /** False when the person has switched off every reminder email. */
  emailsOn: boolean;
}

/** One user's data. */
export interface Store {
  listEvents(): Promise<EventRecord[]>; // deleted events excluded
  getEvent(id: string): Promise<EventRecord | null>; // null when deleted
  insertEvent(event: EventRecord): Promise<boolean>; // false when the id already exists
  updateEvent(id: string, patch: Partial<EventRecord>): Promise<void>;
  softDelete(id: string, at: Date): Promise<void>;
  restore(id: string): Promise<void>;
  listReminders(eventId: string): Promise<ReminderRow[]>;
  listAllReminders(): Promise<ReminderRow[]>; // of events not deleted
  setReminderState(id: string, state: 'scheduled' | 'off'): Promise<void>; // never a sent one
  listProblemReminders(): Promise<ReminderRow[]>; // failed or missed, not yet dismissed
  acknowledgeReminders(ids: string[], at: Date): Promise<void>;
  applyReminderDiff(eventId: string, diff: ReminderDiff): Promise<void>;
  getSettings(): Promise<UserSettings | null>;
  saveSettings(settings: UserSettings): Promise<void>; // everything but emailsOn
  setEmailsOn(on: boolean): Promise<void>;
}

/** Operations with no signed-in user: the timer, email links and the calendar feed. */
export interface AdminStore {
  forUser(userId: string): Store;
  /** The address the person logs in with, where their reminders go. */
  emailOf(userId: string): Promise<string | null>;
  claimDue(now: Date, limit: number): Promise<ReminderRow[]>;
  getReminder(id: string): Promise<ReminderRow | null>;
  markSent(id: string, at: Date): Promise<void>;
  markRetry(id: string, error: string): Promise<void>;
  defer(id: string, remindAt: Date): Promise<void>;
  markState(id: string, state: ReminderState): Promise<void>;
  lastSentAt(eventId: string): Promise<Date | null>;
  touchTimer(now: Date): Promise<void>;
  purgeDeleted(before: Date): Promise<void>;
  findUserByFeedToken(token: string): Promise<string | null>;
}
