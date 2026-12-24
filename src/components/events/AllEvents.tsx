'use client';

import { CalendarDays, CalendarPlus, History, ListChecks, Search, SearchX, UserCheck } from 'lucide-react';
import { DateTime } from 'luxon';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { daysIn, isOver, keyDate, nameOfPeriod, periodFromQuery, periodOf, periodToQuery, type Period } from '@/lib/domain/calendar';
import { toInstant } from '@/lib/domain/dates';
import { band, dayText, daysUntil, isHot, leftText, nextStep, stepText, toneOf, type Step, type Tone } from '@/lib/domain/journey';
import type { EventRecord } from '@/lib/domain/types';
import { Empty } from '@/components/ui/Empty';
import { useEvents } from '@/components/useEvents';
import type { EventActions } from './actions-type';
import { Art } from './Art';
import { DraftOffer } from './DraftOffer';
import { DateBar, NOTHING } from './DateBar';
import { EventCalendar } from './EventCalendar';
import { EventSheet, useSheet } from './EventSheet';
import { marksOf, type Mark } from './marks';
import { afterSave, Notices, Warning } from './Notices';

const SEARCHABLE_FROM = 9; // a search box only earns its place on a long list
const FILTERS = [['all', 'All'], ['todo', 'To do'], ['going', 'Going'], ['past', 'Past']] as const;
type Filter = (typeof FILTERS)[number][0];

interface Row { event: EventRecord; step: Step | null; over: boolean; date: Date | null }
interface Group { name: string; tone: Tone | null; rows: Row[] }

/** Nearest first, in the same bands as the colours; then by month, then without a date. */
function groupsOf(rows: Row[], now: Date, userTz: string): Group[] {
  const groups: Group[] = [];
  const into = (name: string, tone: Tone | null, row: Row) => {
    const last = groups.find((g) => g.name === name);
    if (last) last.rows.push(row); else groups.push({ name, tone, rows: [row] });
  };
  for (const row of rows) {
    if (row.over) { into('Past', null, row); continue; }
    if (!row.step) { into('No date yet', null, row); continue; }
    if (row.step.kind === 'on') { into('On now', 'set', row); continue; }
    const tone = band(daysUntil(row.step.at, now, userTz));
    const month = dayText(row.step.at, userTz, now, true).split(' ').slice(2).join(' ');
    into(tone === 'now' ? 'Next 3 days' : tone === 'soon' ? 'Next 10 days' : month, tone, row);
  }
  return groups;
}

/** The date of a row. Its group already says "On now", so then only the end is left to say. */
function whenLine(step: Step, now: Date, tz: string) {
  if (step.kind !== 'on') return stepText(step, now, tz, { relative: false });
  if (step.dateOnly && daysUntil(step.at, now, tz) <= 0) return 'Today';
  return stepText(step, now, tz, { relative: false }).replace('On now, until', 'Until');
}

/** What a date was, once it is behind you. */
const WAS: Record<string, string> = { 'Registration closes': 'Registration closed', 'Submission due': 'Submission was due', Starts: 'Started', Ends: 'Ended' };

/** The chosen dates in order, under their day, or under their month over a longer time. */
function datedGroups(events: EventRecord[], period: Period, userTz: string, now: Date) {
  const byDay = daysIn(period) <= 35;
  const running = new Set<string>();
  const groups = new Map<string, Mark[]>();
  for (const mark of marksOf(events, userTz, now)) {
    if (mark.day < period.from || mark.day > period.to) continue;
    // An event of several days is one line: its start, or the first of these days it is on.
    if (mark.more && running.has(mark.event.id)) continue;
    if (mark.more || mark.label === 'Starts') running.add(mark.event.id);
    const key = byDay ? mark.day : mark.day.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), mark]);
  }
  return { byDay, groups: [...groups] };
}

export function AllEvents({
  events: serverEvents, userTz, now: serverNow, actions, warning, initialView = 'list', search = '',
}: {
  events: EventRecord[];
  userTz: string;
  now: string;
  actions: EventActions;
  warning: { message: string; reminderIds: string[] } | null;
  initialView?: 'list' | 'calendar';
  search?: string;
}) {
  const state = useEvents({ events: serverEvents, actions, now: serverNow });
  const { events, now } = state;
  const [form, setForm] = useSheet(search);
  const [view, setView] = useState(initialView);
  const today = DateTime.fromJSDate(now, { zone: userTz }).toFormat('yyyy-MM-dd');
  // Null until some dates are chosen: then the list shows any date and the calendar the next five weeks.
  const [period, setPeriod] = useState(() => periodFromQuery(search, today));
  const [filter, setFilter] = useState<Filter>('all');
  const [term, setTerm] = useState('');

  useEffect(() => {
    const query = [view === 'calendar' && 'view=calendar', period && periodToQuery(period, today)].filter(Boolean).join('&');
    window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
  }, [view, period, today]);

  const q = term.trim().toLowerCase();
  const rows = useMemo(() => events
    .map((event): Row => {
      const step = nextStep(event, now);
      const key = keyDate(event, now);
      const over = !step && isOver(event, now);
      return { event, step, over, date: step?.until ?? (key ? toInstant(key, event.timezone, 'end') : null) };
    })
    .filter(({ event }) => !q || [event.title, event.organizer, event.location, ...event.tags].some((t) => t?.toLowerCase().includes(q)))
    .sort((a, b) => (a.date?.getTime() ?? Infinity) - (b.date?.getTime() ?? Infinity)), [events, now, q]);

  const matching = rows.filter(({ event, step, over }) =>
    filter === 'past' ? over
      : filter === 'going' ? event.status === 'registered' && !over
      : filter === 'todo' ? step?.kind === 'closes' || step?.kind === 'due'
      : !over);
  const listed = filter === 'past' ? [...matching].reverse() : [...matching.filter((r) => r.step?.kind === 'on'), ...matching.filter((r) => r.step?.kind !== 'on')];
  // Chosen dates and the calendar also show what has been, so turning back is never empty by mistake.
  const onCalendar = (filter === 'all' ? rows.filter((r) => r.event.status !== 'skipped') : matching).map((r) => r.event);

  const past = ({ event }: Row) => event.status === 'skipped' ? 'Not going' : event.status === 'attended' ? 'You went'
    : event.eventStart || event.eventEnd ? 'Ended' : 'Closed';
  const shown = period ?? periodOf('next-weeks', today);
  const dated = view === 'list' && period ? datedGroups(onCalendar, period, userTz, now) : null;
  const choose = (next: Period | null) => setPeriod(next && view === 'calendar' && nameOfPeriod(next, today) === 'next-weeks' ? null : next);

  const clear = () => { setPeriod(null); setFilter('all'); setTerm(''); };
  // The button that was pressed goes away with the message, so the keyboard moves to what it changed.
  const then = (change: () => void, selector: string) => () => { change(); document.querySelector<HTMLElement>(selector)?.focus(); };

  const noMatch = !!q && !matching.length;
  const emptyList = view === 'list' && !period && !listed.length;
  const add = { label: 'Add event', onClick: () => setForm({}), main: true };
  /** Says why there is nothing, whichever way it came to be empty. */
  const message = !events.length ? <Empty icon={CalendarPlus} title="No events yet" action={add}>Paste a link to add your first one.</Empty>
    : noMatch ? <Empty icon={SearchX} title={`No match for “${term.trim()}”`} action={{ label: 'Clear search', onClick: then(() => setTerm(''), '.find input') }}>Try part of the name, the organiser or the place.</Empty>
    : !emptyList ? (
      <Empty icon={CalendarDays} title={NOTHING[shown.unit]} action={dated ? { label: 'Clear filter', onClick: then(clear, '.cal-bar .dropdown-button') } : undefined}>
        {dated ? 'Try other dates, or see everything.' : 'Try other dates with the arrows above.'}
      </Empty>
    )
    : filter === 'past' ? <Empty icon={History} title="No past events">Events move here once their dates are over.</Empty>
    : filter === 'going' ? <Empty icon={UserCheck} title="Not going to anything yet">Press “I’ve registered” on an event and it shows here.</Empty>
    : filter === 'todo' ? <Empty icon={ListChecks} title="Nothing left to do">No registration or submission is waiting for you.</Empty>
    : <Empty icon={CalendarPlus} title="Nothing ahead" action={add}>Everything you saved is under Past.</Empty>;

  function rowOf({ event, step, over }: Row, key: string, tone: Tone | undefined, gone: boolean, when: string, left: string, hot: boolean) {
    const state = event.status === 'registered' && !over ? <span className="going">Going</span>
      : !period && step?.kind === 'starts' && event.registrationClose ? 'Registration closed' : '';
    return (
      <li key={key}>
        <Link className={`row${gone ? ' gone' : ''}`} href={`/events/${event.id}`} data-tone={tone ?? 'later'}>
          <Art title={event.title} tone={tone ?? 'later'} imageUrl={event.imageUrl} />
          <span className="row-name"><strong>{event.title}</strong><small>{[event.organizer, event.location ?? (event.mode === 'online' ? 'Online' : null)].filter(Boolean).join(', ')}</small></span>
          <span className="row-when">{when}</span>
          <span className="row-state">{state}</span>
          <span className={`row-left${hot ? ' hot' : ''}`}>{left}</span>
        </Link>
      </li>
    );
  }

  return (
    <div className="page wide">
      <header className="all-head">
        <h1>Events</h1>
        {events.length >= SEARCHABLE_FROM && (
          <label className="find">
            <Search size={20} aria-hidden />
            <input type="search" placeholder="Search events" aria-label="Search events" value={term} onChange={(e) => setTerm(e.target.value)} />
          </label>
        )}
        <div className="seg" role="group" aria-label="Show">
          {FILTERS.map(([value, text]) => (
            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{text}</button>
          ))}
        </div>
        <div className="seg" role="group" aria-label="View">
          {(['list', 'calendar'] as const).map((value) => (
            <button key={value} type="button" aria-pressed={view === value} onClick={() => setView(value)}>{value === 'list' ? 'List' : 'Calendar'}</button>
          ))}
        </div>
      </header>
      <Warning warning={warning} actions={actions} />
      {events.length > 0 && (
        <DateBar period={view === 'calendar' ? shown : period} first={view === 'calendar' ? 'next-weeks' : 'any'} today={today}
          filtered={filter !== 'all' || !!q} onPeriod={choose} clearedBelow={noMatch || !!dated && !dated.groups.length} onClear={clear} />
      )}

      {noMatch || emptyList ? message
        : view === 'calendar' ? (
        <EventCalendar key={`${shown.from} ${shown.to}`} events={onCalendar} userTz={userTz} now={now} period={shown} onPeriod={choose} empty={message} />
      ) : dated ? (dated.groups.length ? dated.groups.map(([key, marks]) => {
        const at = DateTime.fromISO(dated.byDay ? key : `${key}-01`).setLocale('en-GB');
        const name = key === today ? 'Today' : at.toFormat(`${dated.byDay ? 'ccc d LLL' : 'LLLL'}${key.slice(0, 4) === today.slice(0, 4) ? '' : ' yyyy'}`);
        const count = new Set(marks.map((m) => m.event.id)).size;
        return (
          <section key={key} className="group">
            <h2>{name}{(!dated.byDay || count > 1) && <span>{count} {count === 1 ? 'event' : 'events'}</span>}</h2>
            <ul aria-label={name}>
              {marks.map((mark) => {
                const row = rows.find((r) => r.event.id === mark.event.id)!;
                const was = mark.day < today;
                const what = was ? WAS[mark.label] ?? 'Was on' : mark.label === 'Continues' ? 'On' : mark.label;
                const day = DateTime.fromISO(mark.day).setLocale('en-GB').toFormat('ccc d LLL');
                const days = daysUntil(DateTime.fromISO(mark.day, { zone: userTz }).toJSDate(), now, userTz);
                return rowOf(row, `${mark.event.id} ${mark.label}`, mark.tone, was, dated.byDay ? what : `${what} ${day}`,
                  row.over ? (past(row) === what ? '' : past(row)) : days > 0 ? `${days} ${days === 1 ? 'day' : 'days'}` : '', !was && days <= 3 && mark.tone === 'now');
              })}
            </ul>
          </section>
        );
      }) : message) : groupsOf(listed, now, userTz).map((group) => (
        <section key={group.name} className="group">
          <h2 data-tone={group.tone ?? undefined}>{group.name}<span>{group.rows.length} {group.rows.length === 1 ? 'event' : 'events'}</span></h2>
          <ul aria-label={group.name}>
            {group.rows.map((row) => {
              const { event, step, over, date } = row;
              return rowOf(row, event.id, toneOf(event, step, now, userTz), over,
                step ? whenLine(step, now, userTz) : date ? dayText(date, userTz, now) : 'Add a date to get emails',
                over ? past(row) : step && step.kind !== 'on' ? leftText(step, now, userTz) : '', !!step && isHot(step, now, userTz));
            })}
          </ul>
        </section>
      ))}

      {form && (
        <EventSheet form={form} userTz={userTz} actions={actions} refresh={state.refresh} onClose={() => setForm(null)}
          onOpenDuplicate={(id) => window.location.assign(`/events/${id}`)} onSaved={afterSave(state, actions, setForm)} />
      )}
      <Notices state={state} events={events} onEdit={(event) => setForm({ event })}>
        <DraftOffer formOpen={!!form} onContinue={() => setForm({})} />
      </Notices>
    </div>
  );
}
