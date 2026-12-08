import { tabOf, toInstant } from './dates';
import type { EventRecord, EventType, FeeType, Mode, Status } from './types';

export interface Query {
  tab: 'upcoming' | 'ongoing' | 'past' | 'all';
  search: string;
  type?: EventType;
  mode?: Mode;
  cost?: FeeType;
  status?: Status;
  country?: string;
  tag?: string;
  from?: string; // YYYY-MM-DD, compared with the event start date
  to?: string;
  sort: 'deadline' | 'date' | 'added' | 'name';
}

const same = (a: string | null, b: string) => (a ?? '').toLowerCase() === b.toLowerCase();

function matches(e: EventRecord, q: Query, now: Date): boolean {
  if (q.tab !== 'all' && tabOf(e, now) !== q.tab) return false;
  if (q.type && e.type !== q.type) return false;
  if (q.mode && e.mode !== q.mode) return false;
  if (q.cost && e.feeType !== q.cost) return false;
  if (q.status && e.status !== q.status) return false;
  if (q.country && !same(e.country, q.country)) return false;
  if (q.tag && !e.tags.some((t) => same(t, q.tag!))) return false;
  const day = e.eventStart?.slice(0, 10);
  if (q.from && (!day || day < q.from)) return false;
  if (q.to && (!day || day > q.to)) return false;

  const needle = q.search.trim().toLowerCase();
  if (!needle) return true;
  return [e.title, e.organizer, e.notes, ...e.tags].some((v) => v?.toLowerCase().includes(needle));
}

const startMs = (e: EventRecord) =>
  e.eventStart ? toInstant(e.eventStart, e.timezone, 'start').getTime() : Number.MAX_SAFE_INTEGER;

function compare(sort: Query['sort'], now: Date): (a: EventRecord, b: EventRecord) => number {
  if (sort === 'name') return (a, b) => a.title.localeCompare(b.title, 'en', { sensitivity: 'base' });
  if (sort === 'added') return (a, b) => b.createdAt.localeCompare(a.createdAt);
  if (sort === 'date') return (a, b) => startMs(a) - startMs(b);

  const openDeadline = (e: EventRecord) => {
    if (!e.registrationClose) return Number.MAX_SAFE_INTEGER;
    const at = toInstant(e.registrationClose, e.timezone, 'end').getTime();
    return at > now.getTime() ? at : Number.MAX_SAFE_INTEGER;
  };
  return (a, b) => openDeadline(a) - openDeadline(b) || startMs(a) - startMs(b);
}

export function queryEvents(events: EventRecord[], q: Query, now: Date): EventRecord[] {
  return events.filter((e) => matches(e, q, now)).sort(compare(q.sort, now));
}

export function tabCounts(events: EventRecord[], now: Date): Record<Query['tab'], number> {
  const counts = { upcoming: 0, ongoing: 0, past: 0, all: events.length };
  for (const e of events) counts[tabOf(e, now)] += 1;
  return counts;
}
