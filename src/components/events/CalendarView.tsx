'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DateTime } from 'luxon';
import { addMonths, marksIn, monthDays } from '@/lib/domain/calendar';
import type { EventRecord } from '@/lib/domain/types';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function CalendarView({
  events, month, today, onMonth, onOpen,
}: {
  events: EventRecord[];
  month: string;
  today: string;
  onMonth: (month: string) => void;
  onOpen: (id: string) => void;
}) {
  const marks = marksIn(events, month);
  const day = (iso: string) => DateTime.fromISO(iso).setLocale('en-US');

  return (
    <div className="calendar">
      <div className="month-bar">
        <h2 className="h2">{day(`${month}-01`).toFormat('LLLL yyyy')}</h2>
        <button type="button" className="btn secondary icon" aria-label="Previous month" onClick={() => onMonth(addMonths(month, -1))}>
          <ChevronLeft size={18} aria-hidden />
        </button>
        <button type="button" className="btn secondary" onClick={() => onMonth(today.slice(0, 7))}>Today</button>
        <button type="button" className="btn secondary icon" aria-label="Next month" onClick={() => onMonth(addMonths(month, 1))}>
          <ChevronRight size={18} aria-hidden />
        </button>
        <span className="legend">
          <i className="mark-dot deadline" /> Deadline <i className="mark-dot start" /> Event starts
        </span>
      </div>

      <div className="month">
        {WEEKDAYS.map((w) => <div key={w} className="weekday">{w}</div>)}
        {monthDays(month).map((iso, i) => (
          <div key={iso ?? `blank-${i}`} className="cell">
            {iso && <span className={`cell-day${iso === today ? ' today' : ''}`}>{Number(iso.slice(8))}</span>}
            {marks.filter((m) => m.date === iso).map((m) => (
              <button key={`${m.eventId}-${m.label}`} type="button" className={`mark ${m.kind}`}
                aria-label={`${m.label}: ${m.title}`} title={`${m.label}: ${m.title}`} onClick={() => onOpen(m.eventId)}>
                <i className={`mark-dot ${m.kind}`} />
                <span>{m.title}</span>
              </button>
            ))}
          </div>
        ))}
      </div>

      {/* On phones the grid shows dots only, so the month is listed underneath. */}
      <ul className="agenda" aria-label="This month">
        {marks.map((m) => (
          <li key={`${m.eventId}-${m.label}`}>
            <button type="button" onClick={() => onOpen(m.eventId)}>
              <i className={`mark-dot ${m.kind}`} />
              <span>
                <b>{m.title}</b>
                <small>{day(m.date).toFormat('LLL d')} · {m.label}</small>
              </span>
            </button>
          </li>
        ))}
        {marks.length === 0 && <li className="muted">Nothing dated this month.</li>}
      </ul>
    </div>
  );
}
