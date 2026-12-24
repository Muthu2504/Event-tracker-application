'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DateTime } from 'luxon';
import { useId, useRef, useState } from 'react';
import { DateInput } from '@/components/ui/DateInput';
import { MenuSelect } from '@/components/ui/MenuSelect';
import { daysIn, movePeriod, nameOfPeriod, PERIODS, periodOf, type Period, type PeriodName, type Unit } from '@/lib/domain/calendar';

/** Short enough to see whole. The arrows reach tomorrow and last year in one step. */
const MENU = PERIODS.filter(([name]) => !['next-weeks', 'tomorrow', 'last-year'].includes(name));
const UNIT_NAME: Record<Unit, string> = { weeks: '5 weeks', day: 'One day', week: 'One week', month: 'One month', year: 'One year', custom: 'Custom dates' };
export const NOTHING: Record<Unit, string> = {
  weeks: 'Nothing in these weeks', day: 'Nothing on this day', week: 'Nothing in this week', month: 'Nothing in this month', year: 'Nothing in this year', custom: 'Nothing in these dates',
};
const textOf = (name: PeriodName | 'any') => (name === 'any' ? 'Any date' : PERIODS.find(([n]) => n === name)![1]);
const at = (day: string) => DateTime.fromISO(day).setLocale('en-GB');

function titleOf(period: Period, today: string) {
  const year = (day: string) => (day.slice(0, 4) === today.slice(0, 4) ? '' : ' yyyy');
  return period.unit === 'year' ? period.from.slice(0, 4)
    : period.unit === 'month' ? at(period.from).toFormat('LLLL yyyy')
    : daysIn(period) === 1 ? at(period.from).toFormat(`cccc d LLLL${year(period.from)}`)
    : `${at(period.from).toFormat(`d LLL${year(period.from)}`)} to ${at(period.to).toFormat(`d LLL${year(period.to)}`)}`;
}

/** Which dates to show. The list and the calendar share it, so a choice stays when the view changes. */
export function DateBar({ period, first, today, filtered, clearedBelow, onPeriod, onClear }: {
  /** Null is the list's "Any date". */
  period: Period | null;
  /** What this view shows when nothing is chosen. */
  first: 'any' | 'next-weeks';
  today: string;
  /** Something besides the dates is narrowing it, such as "Going" or a search. */
  filtered: boolean;
  /** The message for an empty list has its own button for this, so it is not here twice. */
  clearedBelow?: boolean;
  /** Null goes back to the first choice. */
  onPeriod: (period: Period | null) => void;
  onClear: () => void;
}) {
  const id = useId();
  const bar = useRef<HTMLDivElement>(null);
  // What is typed in the two boxes, which can be ahead of what is shown until it makes sense.
  const [draft, setDraft] = useState({ from: period?.from ?? '', to: period?.to ?? '' });
  const key = `${period?.from} ${period?.to}`;
  const [seen, setSeen] = useState(key);
  if (key !== seen) {
    setSeen(key);
    setDraft({ from: period?.from ?? '', to: period?.to ?? '' });
  }
  const backwards = at(draft.from).isValid && at(draft.to).isValid && draft.from > draft.to;
  const name = period ? nameOfPeriod(period, today) : 'any';
  const text = name ? textOf(name) : UNIT_NAME[period!.unit];

  function type(change: Partial<typeof draft>) {
    const next = { ...draft, ...change };
    setDraft(next);
    if (at(next.from).isValid && at(next.to).isValid && next.from <= next.to) onPeriod({ unit: 'custom', ...next });
  }
  function clear() {
    onClear();
    bar.current?.querySelector<HTMLElement>('.dropdown-button')?.focus(); // this button is about to go
  }

  return (
    <>
      <div ref={bar} className="cal-bar">
        {period && <h2 aria-live="polite">{titleOf(period, today)}</h2>}
        {!clearedBelow && (filtered || period?.unit === 'custom' || name !== first) && <button type="button" className="text-btn cal-clear" onClick={clear}>Clear filter</button>}
        <MenuSelect menuLabel="Dates to show" buttonLabel={`Dates: ${text}`} value={name ?? ''}
          options={() => [{ value: first, text: textOf(first) }, ...MENU.map(([value, text]) => ({ value, text }))]}
          onChange={(value) => onPeriod(value === first ? null : value === 'custom' ? { ...(period ?? periodOf('next-weeks', today)), unit: 'custom' } : periodOf(value as Exclude<PeriodName, 'custom'>, today))}>
          {text}
        </MenuSelect>
        {period && <div className="cal-steps">
          <button type="button" className="step-btn" aria-label="Earlier" data-tip="Earlier" onClick={() => onPeriod(movePeriod(period, -1))}><ChevronLeft size={20} aria-hidden /></button>
          <button type="button" className="step-btn" aria-label="Later" data-tip="Later" onClick={() => onPeriod(movePeriod(period, 1))}><ChevronRight size={20} aria-hidden /></button>
        </div>}
      </div>

      {period?.unit === 'custom' && (
        <div className="cal-custom" role="group" aria-label="Custom dates">
          {([['from', 'From'], ['to', 'To']] as const).map(([key, label]) => (
            <div key={key} className="field">
              <label htmlFor={`${id}${key}`}>{label}</label>
              <DateInput id={`${id}${key}`} label={label} value={draft[key]} today={today} onChange={(v) => type({ [key]: v })}
                invalid={draft[key] === 'invalid' || backwards} describedBy={draft[key] === 'invalid' || backwards ? `${id}note` : undefined} />
            </div>
          ))}
          {(backwards || draft.from === 'invalid' || draft.to === 'invalid') && (
            <p id={`${id}note`} className="error-text" role="alert">{backwards ? '“From” is after “To”. Change one of them.' : 'Write a date like 20 Mar 2027.'}</p>
          )}
        </div>
      )}
    </>
  );
}
