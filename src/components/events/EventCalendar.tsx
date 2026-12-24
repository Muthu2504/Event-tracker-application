'use client';

import { ChevronRight } from 'lucide-react';
import { DateTime } from 'luxon';
import Link from 'next/link';
import { useState } from 'react';
import { daysIn, type Period } from '@/lib/domain/calendar';
import type { EventRecord } from '@/lib/domain/types';
import { NOTHING } from './DateBar';
import { KIND_DATE } from './labels';
import { marksOf, type Mark } from './marks';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PER_DAY = 2;
const PER_MONTH = 4;
const LONGEST_GRID = 70; // days; a longer time is shown by month

/** What is on, day by day or month by month, for the dates chosen in the menu. */
export function EventCalendar({ events, userTz, now, period, onPeriod }: {
  events: EventRecord[]; userTz: string; now: Date; period: Period; onPeriod: (period: Period) => void;
}) {
  const [open, setOpen] = useState<string[]>([]);
  const today = DateTime.fromJSDate(now, { zone: userTz }).toFormat('yyyy-MM-dd');
  const at = (day: string) => DateTime.fromISO(day).setLocale('en-GB');
  const length = daysIn(period);
  const byMonth = length > LONGEST_GRID;
  const shown = marksOf(events, userTz, now).filter((m) => m.day >= period.from && m.day <= period.to
    // On a long view an event stands on its first and last day, and on today.
    && (m.more !== 'middle' || length <= 7 || (!byMonth && m.day === today)));

  const link = (m: Mark, note = m.label) => (
    <Link key={`${m.event.id}-${m.label}-${m.day}`} href={`/events/${m.event.id}`} data-tone={m.tone}>{m.event.title}<small>{note}</small></Link>
  );

  return (
    <div>
      {length === 1 ? <div className="cal-list">{shown.map((m) => link(m))}</div>
        : byMonth ? <Months marks={shown} period={period} today={today} link={link} onMonth={(month) => onPeriod({ unit: 'month', from: `${month}-01`, to: at(`${month}-01`).endOf('month').toFormat('yyyy-MM-dd') })} />
        : (
        <div className="cal">
          {WEEKDAYS.map((d) => <div key={d} className="cal-h" aria-hidden="true">{d}</div>)}
          {Array.from({ length: daysIn({ from: at(period.from).startOf('week').toFormat('yyyy-MM-dd'), to: at(period.to).endOf('week').toFormat('yyyy-MM-dd') }) }, (_, i) => at(period.from).startOf('week').plus({ days: i })).map((day) => {
            const key = day.toFormat('yyyy-MM-dd');
            const outside = key < period.from || key > period.to; // only there to fill the week
            if (outside) return <div key={key} className="cal-day empty out" aria-hidden="true" />;
            const on = shown.filter((m) => m.day === key);
            const all = length <= 7 || open.includes(key) || on.length <= PER_DAY;
            const isToday = key === today;
            return (
              <div key={key} className={['cal-day', key < today ? 'past' : '', isToday ? 'today' : '', on.length ? '' : 'empty'].filter(Boolean).join(' ')}>
                <h3>
                  <span className="cal-num" aria-hidden="true">{isToday ? 'Today' : day.day === 1 || key === period.from ? day.toFormat('d LLL') : day.day}</span>
                  <span className="cal-full">{isToday ? 'Today' : day.toFormat('ccc d LLL')}</span>
                </h3>
                {(all ? on : on.slice(0, PER_DAY)).map((m) => link(m))}
                {!all && <button type="button" className="text-btn" onClick={() => setOpen([...open, key])}>{on.length - PER_DAY} more</button>}
              </div>
            );
          })}
        </div>
      )}
      {!shown.length && <p className="quiet cal-none" role="status">{NOTHING[period.unit]}</p>}
    </div>
  );
}

/** A long time, one box a month. A month opens on its own. */
function Months({ marks, period, today, link, onMonth }: {
  marks: Mark[]; period: Period; today: string; link: (m: Mark, note?: string) => React.ReactNode; onMonth: (month: string) => void;
}) {
  const byMonth = new Map<string, Mark[]>();
  const first = DateTime.fromISO(period.from).startOf('month');
  const count = Math.round(DateTime.fromISO(period.to).startOf('month').diff(first, 'months').months) + 1;
  // Every month of a year; over a longer time only those with something in them.
  if (count <= 13) for (let i = 0; i < count; i++) byMonth.set(first.plus({ months: i }).toFormat('yyyy-MM'), []);
  for (const mark of marks) {
    const month = mark.day.slice(0, 7);
    const list = byMonth.get(month) ?? [];
    // An event that starts and ends in the same month is one line.
    if (mark.more && list.some((m) => m.event.id === mark.event.id && m.label === KIND_DATE.event_start)) continue;
    byMonth.set(month, [...list, mark]);
  }
  return (
    <div className="cal-months">
      {[...byMonth].map(([month, list]) => {
        const at = DateTime.fromISO(`${month}-01`).setLocale('en-GB');
        const rest = list.length - PER_MONTH;
        return (
          <section key={month} className={['cal-month', month === today.slice(0, 7) ? 'today' : '', list.length ? '' : 'empty'].filter(Boolean).join(' ')}>
            <h3><button type="button" onClick={() => onMonth(month)}>{at.toFormat(period.unit === 'year' ? 'LLLL' : 'LLLL yyyy')}<ChevronRight size={18} aria-hidden /></button></h3>
            {list.slice(0, PER_MONTH).map((m) => link(m, `${DateTime.fromISO(m.day).setLocale('en-GB').toFormat('ccc d')}, ${m.label.toLowerCase()}`))}
            {rest > 0 && <button type="button" className="text-btn" onClick={() => onMonth(month)}>{rest} more</button>}
          </section>
        );
      })}
    </div>
  );
}
