export type LocalDateTime = string; // 'YYYY-MM-DD' or 'YYYY-MM-DDTHH:mm'

export const EVENT_TYPES = ['hackathon', 'designathon', 'conference', 'expo', 'workshop', 'competition', 'meetup'] as const;
export const STATUSES = ['saved', 'interested', 'registered', 'skipped', 'attended'] as const;
export const REMINDER_KINDS = ['registration', 'submission', 'event_start'] as const;
export const MODES = ['online', 'offline', 'hybrid'] as const;
export const FEE_TYPES = ['free', 'paid'] as const;

export type EventType = (typeof EVENT_TYPES)[number];
export type Status = (typeof STATUSES)[number];
export type ReminderKind = (typeof REMINDER_KINDS)[number];
export type Mode = (typeof MODES)[number];
export type FeeType = (typeof FEE_TYPES)[number];

export interface EventRecord {
  id: string;
  title: string;
  sourceUrl: string | null;
  canonicalUrl: string | null;
  type: EventType | null;
  organizer: string | null;
  description: string | null;
  imageUrl: string | null;
  mode: Mode | null;
  location: string | null;
  country: string | null;
  feeType: FeeType | null;
  feeAmount: number | null;
  currency: string | null;
  timezone: string;
  registrationOpen: LocalDateTime | null;
  registrationClose: LocalDateTime | null;
  submissionDeadline: LocalDateTime | null;
  resultDate: LocalDateTime | null;
  eventStart: LocalDateTime | null;
  eventEnd: LocalDateTime | null;
  status: Status;
  tags: string[];
  notes: string | null;
  disabledReminders: ReminderKind[];
  createdAt: string;
  /** The steps towards the submission. Missing or empty when there is no plan. */
  plan?: PlanStep[];
}

/** `by` is 'YYYY-MM-DD'. */
export interface PlanStep { text: string; by: string; done: boolean }
