import type { EventRecord } from '@/lib/domain/types';

export const IST = 'Asia/Kolkata';

export function makeEvent(over: Partial<EventRecord> = {}): EventRecord {
  return {
    id: 'e1', title: 'Accessible Cities Designathon', sourceUrl: null, canonicalUrl: null, type: null,
    organizer: null, description: null, imageUrl: null, mode: null, location: null, country: null,
    feeType: null, feeAmount: null, currency: null, timezone: IST,
    registrationOpen: null, registrationClose: null, submissionDeadline: null, resultDate: null,
    eventStart: null, eventEnd: null, status: 'saved', tags: [], notes: null,
    disabledReminders: [], createdAt: '2027-01-01T00:00:00.000Z',
    ...over,
  };
}
