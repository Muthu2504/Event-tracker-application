'use client';

import { CalendarDays, Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { DateTime } from 'luxon';
import { useState } from 'react';
import { DateInput } from '@/components/ui/DateInput';
import { MenuSelect } from '@/components/ui/MenuSelect';
import { addMonths, marksBetween, marksIn, monthDays, PRESETS, rangeOf, type Mark, type Preset } from '@/lib/domain/calendar';
import type { EventRecord } from '@/lib/domain/types';
import { isGoing } from './labels';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** Marks a day cell can hold before it says how many more there are. */
const SHOWN = 2;
/** Tinting every day of a month or year would say nothing and shout it. */
const UNTINTED: Span['preset'][] = ['month', 'this-month', 'last-month', 'this-year', 'last-year'];

/** The days being looked at: one day, a ready-made range, a month or two chosen dates. */
export interface Span {
  preset: Preset | 'day' | 'month' | 'custom';
  from: string;
  to: string;
}

export const daySpan = (iso: string): Span => ({ preset: 'day', from: iso, to: iso });

const day = (iso: string) => DateTime.fromISO(iso).setLocale('en-US');
const goingIds = (events: EventRecord[]) => new Set(events.filter((e) => isGoing(e.status)).map((e) => e.id));

export function spanTitle(span: Span, today: string): string {
  if (span.from === span.to) {
    const near = { [today]: 'Today', [rangeOf('tomorrow', today).from]: 'Tomorrow', [rangeOf('yesterday', today).from]: 'Yesterday' }[span.from];
    return [near, day(span.from).toFormat('ccc, LLL d')].filter(Boolean).join(' · ');
  }
  // The page title already names the month.
  if (span.preset === 'this-month') return 'This month';
  if (span.preset === 'last-month') return 'Last month';
  if (span.preset === 'month') return 'Whole month';
  if (span.preset === 'this-year' || span.preset === 'last-year') return day(span.from).toFormat('yyyy');
  const format = span.from.slice(0, 4) === span.to.slice(0, 4) ? 'LLL d' : 'LLL d, yyyy';
  return `${day(span.from).toFormat(format)} – ${day(span.to).toFormat(format)}`;
}

export function CalendarView({
  events, month, today, span, onMonth, onSpan, onOpen,
}: {
  events: EventRecord[];
  month: string;
  today: string;
  span: Span;
  onMonth: (month: string) => void;
  onSpan: (span: Span) => void;
  onOpen: (id: string) => void;
}) {
  const marks = marksIn(events, month);
  const going = goingIds(events);
  const [custom, setCustom] = useState(span.preset === 'custom');
  const [ends, setEnds] = useState({ from: '', to: '' });
  const backwards = !!ends.from && !!ends.to && ends.to < ends.from;

  /** Selects the days and turns the grid to where they are. */
  const look = (next: Span) => {
    onSpan(next);
    const inside = today >= next.from && today <= next.to;
    onMonth((inside ? today : next.from).slice(0, 7));
  };
  const pickDay = (iso: string) => {
    setCustom(false);
    onSpan(daySpan(iso));
  };
  const step = (n: number) => {
    setCustom(false);
    const next = addMonths(month, n);
    look({ preset: 'month', from: `${next}-01`, to: day(`${next}-01`).endOf('month').toFormat('yyyy-MM-dd') });
  };
  const choose = (value: string) => {
    setCustom(value === 'custom');
    if (value !== 'custom') look({ preset: value as Preset, ...rangeOf(value as Preset, today) });
  };
  const setEnd = (key: 'from' | 'to', value: string) => {
    const next = { ...ends, [key]: value === 'invalid' ? '' : value };
    setEnds(next);
    if (next.from && next.to && next.from <= next.to) look({ preset: 'custom', ...next });
  };

  const chosen = custom ? 'custom' : span.preset;
  const rangeName = chosen === 'custom' ? 'Custom range'
    : chosen === 'day' ? day(span.from).toFormat('ccc, LLL d')
      : chosen === 'month' ? 'Whole month'
        : PRESETS.find(([value]) => value === chosen)![1];

  return (
    <div className="calendar">
      <div className="month-bar">
        <MenuSelect menuLabel="Date range" buttonLabel={`Date range: ${rangeName}`} value={chosen}
          options={() => [...PRESETS.map(([value, text]) => ({ value, text })), { value: 'custom', text: 'Custom range' }]}
          onChange={choose}>
          <CalendarDays size={16} aria-hidden />
          {rangeName}
        </MenuSelect>
        <span className="month-steps">
          <button type="button" className="btn secondary icon" aria-label="Previous month" data-tip="Previous month" onClick={() => step(-1)}>
            <ChevronLeft size={18} aria-hidden />
          </button>
          <button type="button" className="btn secondary" onClick={() => { setCustom(false); look(daySpan(today)); }}>Today</button>
          <button type="button" className="btn secondary icon" aria-label="Next month" data-tip="Next month" onClick={() => step(1)}>
            <ChevronRight size={18} aria-hidden />
          </button>
        </span>
      </div>

      {custom && (
        <div className="custom-range">
          {([['from', 'From'], ['to', 'To']] as const).map(([key, label]) => (
            <div key={key}>
              <label className="sr-only" htmlFor={`range-${key}`}>{label}</label>
              <DateInput id={`range-${key}`} label={label} placeholder={label} value={ends[key]} today={today}
                onChange={(v) => setEnd(key, v)} />
            </div>
          ))}
          {backwards && <p className="error-text" role="alert">The second date is before the first.</p>}
        </div>
      )}

      <div className="month">
        {WEEKDAYS.map((w) => <div key={w} className="weekday">{w}</div>)}
        {monthDays(month).map((iso, i) => {
          if (!iso) return <div key={`blank-${i}`} className="cell blank" />;
          const here = marks.filter((m) => m.date === iso);
          const picked = !UNTINTED.includes(span.preset) && iso >= span.from && iso <= span.to;
          const isToday = iso === today;
          const name = [
            day(iso).toFormat('cccc, LLLL d'), isToday && 'today',
            here.length > 0 && `${here.length} ${here.length === 1 ? 'entry' : 'entries'}`,
          ].filter(Boolean).join(', ');
          return (
            <div key={iso} className={`cell${picked ? ' picked' : ''}${picked && span.from === span.to ? ' only' : ''}${isToday ? ' today' : ''}`}>
              {/* Stretched over the cell, so a click anywhere picks the day. */}
              <button type="button" className="cell-day" aria-label={name} aria-pressed={picked} onClick={() => pickDay(iso)}>
                <span className="cell-number">{Number(iso.slice(8))}</span>
                {isToday && <span className="cell-today">Today</span>}
              </button>
              {here.slice(0, SHOWN).map((m) => (
                <button key={`${m.eventId}-${m.label}`} type="button" className={`mark ${going.has(m.eventId) ? 'going' : m.kind}`}
                  aria-label={`${m.label}: ${m.title}${going.has(m.eventId) ? ' (registered)' : ''}`}
                  data-tip={`${m.title} · ${m.label}`} onClick={() => onOpen(m.eventId)}>
                  {going.has(m.eventId) ? <Check size={12} aria-hidden /> : <i className={`mark-dot ${m.kind}`} />}
                  <span>{m.title}</span>
                </button>
              ))}
              {here.length > SHOWN && (
                <button type="button" className="more" aria-label={`+${here.length - SHOWN} more on ${day(iso).toFormat('LLLL d')}`}
                  onClick={() => pickDay(iso)}>
                  +{here.length - SHOWN}<span> more</span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      <p className="legend">
        <i className="mark-dot deadline" /> Deadline <i className="mark-dot start" /> Event starts <Check size={12} className="agenda-check" aria-hidden /> Registered
      </p>
    </div>
  );
}

/** Everything on the chosen days, in full. */
export function DayList({
  events, span, today, onSpan, onOpen,
}: {
  events: EventRecord[];
  span: Span;
  today: string;
  onSpan: (span: Span) => void;
  onOpen: (id: string) => void;
}) {
  const marks = marksBetween(events, span.from, span.to);
  const going = goingIds(events);
  const dates = [...new Set(marks.map((m) => m.date))];
  const next: Mark | undefined = marks.length ? undefined : marksBetween(events, span.to, '9999').find((m) => m.date > span.to);

  return (
    <div className="day-list">
      <h2 className="h2">{spanTitle(span, today)}</h2>
      {marks.length === 0 && (
        <div className="day-empty">
          <span className="empty-icon"><CalendarDays size={24} aria-hidden /></span>
          <p className="muted">{span.from === span.to ? 'Nothing on this day.' : 'Nothing on these dates.'}</p>
          {next && (
            <button type="button" className="btn secondary" onClick={() => onSpan(daySpan(next.date))}>
              Next: {next.title} · {day(next.date).toFormat('LLL d')}
            </button>
          )}
        </div>
      )}
      {dates.map((date) => (
        <section key={date}>
          {span.from !== span.to && <h3>{day(date).toFormat(date.slice(0, 4) === today.slice(0, 4) ? 'ccc, LLL d' : 'ccc, LLL d, yyyy')}</h3>}
          <ul>
            {marks.filter((m) => m.date === date).map((m) => (
              <li key={`${m.eventId}-${m.label}`}>
                <button type="button" className={`entry ${m.kind}`} onClick={() => onOpen(m.eventId)}>
                  <b>{m.title}</b>
                  <small>
                    {m.label}
                    {going.has(m.eventId) && <span className="going-word"> · Registered</span>}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
