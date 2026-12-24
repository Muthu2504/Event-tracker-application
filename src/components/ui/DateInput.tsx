'use client';

import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useRef, useState } from 'react';
import { addMonths, monthDays } from '@/lib/domain/calendar';

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const FORMATS = ['yyyy-MM-dd', 'd/M/yyyy', 'd-M-yyyy', 'd.M.yyyy', 'd MMM yyyy', 'd MMMM yyyy', 'MMM d yyyy', 'MMMM d yyyy'];
const STEPS: Record<string, { days?: number; months?: number }> = {
  ArrowLeft: { days: -1 }, ArrowRight: { days: 1 }, ArrowUp: { days: -7 }, ArrowDown: { days: 7 },
  PageUp: { months: -1 }, PageDown: { months: 1 },
};

const at = (iso: string) => DateTime.fromISO(iso).setLocale('en-US');
const clock = (time: string) => DateTime.fromFormat(time, 'HH:mm').setLocale('en-US').toFormat(time.endsWith(':00') ? 'h a' : 'h:mm a');
const show = (value: string, time = '') => {
  if (!at(value).isValid) return '';
  return `${at(value).toFormat('d LLL yyyy')}${time ? `, ${clock(time)}` : ''}`;
};

const TIME_FORMATS = ['H:mm', 'h:mm a', 'h a'];
/** Every half hour, and the last minute of the day, which many deadlines use. */
const SLOTS = [...Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`), '23:59'];

/** What people type ('6 pm', '18:30'), as 'HH:mm'; null when it is not a time. */
function parseTime(text: string): string | null {
  const clean = text.trim().toUpperCase().replace(/\./g, '').replace(/\s*([AP]M)$/, ' $1');
  for (const format of TIME_FORMATS) {
    const time = DateTime.fromFormat(clean, format, { locale: 'en-US' });
    if (time.isValid) return time.toFormat('HH:mm');
  }
  return null;
}

/** A date with a time typed after it, such as '20 Mar 2027 6 pm'; the time is '' when left out. */
function parseBoth(text: string): { date: string; time: string } | null {
  const date = parseDate(text);
  if (date) return { date, time: '' };
  const parts = text.replace(/,/g, ' ').trim().match(/^(.*\S)\s+(\d{1,2}(?::\d{2})?\s*[ap]\.?m\.?|\d{1,2}:\d{2})$/i);
  const day = parts && parseDate(parts[1]);
  const time = parts && parseTime(parts[2]);
  return day && time ? { date: day, time } : null;
}

/** What people type, as 'yyyy-MM-dd'; null when it is not a date. */
function parseDate(text: string): string | null {
  const clean = text.trim().replace(/,/g, ' ').replace(/\s+/g, ' ');
  for (const format of FORMATS) {
    const date = DateTime.fromFormat(clean, format, { locale: 'en-US' });
    if (date.isValid) return date.toFormat('yyyy-MM-dd');
  }
  return null;
}

/** A date you can type or pick, drawn by the app so it looks the same everywhere. */
export function DateInput({
  id, label, value, onChange, today, invalid, describedBy, time, timeOptional, placeholder,
}: {
  id: string;
  label: string;
  /** 'yyyy-MM-dd', empty, or 'invalid' for text that could not be read. */
  value: string;
  onChange: (value: string, time?: string) => void;
  /** 'HH:mm' or empty. Give it to choose a time along with the day. */
  time?: string;
  timeOptional?: boolean;
  today?: string;
  invalid?: boolean;
  /** The id of the message that explains a problem. */
  describedBy?: string;
  placeholder?: string;
}) {
  const now = today ?? DateTime.now().toFormat('yyyy-MM-dd');
  const timed = time !== undefined;
  const hint = placeholder ?? (timed ? 'Add date and time' : 'Add a date');
  const read = (input: string) => (timed ? parseBoth(input) : parseDate(input) ? { date: parseDate(input)!, time: '' } : null);
  const [text, setText] = useState(() => show(value, time));
  const [focus, setFocus] = useState<string | null>(null); // the day in focus while the calendar is open
  const [place, setPlace] = useState<{ top?: number; bottom?: number; left: number }>({ left: 0 });
  const root = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const open = focus !== null;

  // Follow a value changed from outside, such as "Clear all".
  const key = `${value} ${time ?? ''}`;
  const [seen, setSeen] = useState(key);
  if (key !== seen) {
    setSeen(key);
    const typed = read(text);
    const same = typed ? typed.date === value && (!timed || !typed.time || typed.time === time) : !value;
    if (value !== 'invalid' && !same) setText(show(value, time));
  }

  useEffect(() => {
    if (focus) popup.current?.querySelector<HTMLElement>(`[data-day="${focus}"]`)?.focus();
  }, [focus]);

  // Bring the chosen time, or the morning, into view without scrolling the page.
  useEffect(() => {
    const list = popup.current?.querySelector<HTMLElement>('.time-list');
    // With no time chosen, start at 9 AM rather than at midnight.
    const chosen = list?.querySelector<HTMLElement>('[data-time][aria-pressed="true"]') ?? list?.querySelector<HTMLElement>('[data-time="09:00"]');
    if (list && chosen) list.scrollTop = chosen.offsetTop - list.clientHeight / 2;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (!root.current?.contains(e.target as Node)) setFocus(null);
    };
    const moved = () => setFocus(null);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('scroll', outside, true);
    window.addEventListener('resize', moved);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('scroll', outside, true);
      window.removeEventListener('resize', moved);
    };
  }, [open]);

  function toggle() {
    if (open) return setFocus(null);
    // Fixed to the window, so a scrolling dialog cannot cut it off.
    const field = root.current!.getBoundingClientRect();
    const height = 420;
    const below = field.bottom + 6;
    // Upward, it hangs from the field, whatever its own height turns out to be.
    const up = below + height > window.innerHeight && field.top > window.innerHeight - field.bottom;
    setPlace({
      ...(up ? { bottom: window.innerHeight - field.top + 6 } : { top: below }),
      left: Math.max(8, Math.min(field.left, window.innerWidth - (timed && window.innerWidth >= 460 ? 452 : 332))),
    });
    setFocus(at(value).isValid ? value : now);
  }

  const close = () => {
    setFocus(null);
    button.current?.focus();
  };

  /** With a time the calendar stays open for it; a date alone is done. */
  function pick(day: string) {
    const next = day ? time ?? '' : '';
    setText(show(day, next));
    if (timed) onChange(day, next);
    else onChange(day);
    if (!timed || !day) return close();
    setFocus(day);
  }

  function pickTime(next: string) {
    const day = at(value).isValid ? value : focus!;
    setText(show(day, next));
    onChange(day, next);
  }

  function onKey(e: React.KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // only the calendar closes, not the dialog around it
      setFocus(null);
      button.current?.focus();
      return;
    }
    const step = STEPS[e.key];
    // In the list of times the arrows belong to the list.
    if (!step || (e.target as HTMLElement).closest('.time-list')) return;
    e.preventDefault();
    setFocus(at(focus!).plus(step).toFormat('yyyy-MM-dd'));
  }

  const month = focus?.slice(0, 7) ?? '';
  const slots = time && !SLOTS.includes(time) ? [...SLOTS, time].sort() : SLOTS;

  return (
    <div className="date-input" ref={root}>
      <input id={id} type="text" className="input" value={text} placeholder={hint} autoComplete="off"
        aria-invalid={invalid} aria-describedby={describedBy}
        onChange={(e) => {
          setText(e.target.value);
          const typed = read(e.target.value);
          const next = typed?.date ?? (e.target.value.trim() ? 'invalid' : '');
          // A date typed alone keeps the time already there, unless the time is optional.
          const nextTime = typed ? typed.time || (timeOptional ? '' : time ?? '') : '';
          setSeen(`${next} ${timed ? nextTime : ''}`);
          if (timed) onChange(next, nextTime);
          else onChange(next);
        }}
        onBlur={() => {
          const typed = read(text);
          if (typed) setText(show(typed.date, timed ? typed.time || (timeOptional ? '' : time ?? '') : ''));
        }} />
      <button ref={button} type="button" className="date-button" aria-label={`Open calendar for ${label}`} data-tip="Open calendar"
        aria-expanded={open} aria-haspopup="dialog" onClick={toggle}>
        <CalendarDays size={20} aria-hidden />
      </button>

      {focus && (
        <div ref={popup} className={`date-popup${timed ? ' timed' : ''}`} role="dialog" aria-label="Choose a date" style={place} onKeyDown={onKey}>
          <div className="date-days">
          <div className="date-head">
            <button type="button" aria-label="Previous month" data-tip="Previous month" onClick={() => setFocus(`${addMonths(month, -1)}-01`)}>
              <ChevronLeft size={20} aria-hidden />
            </button>
            <strong aria-live="polite">{at(`${month}-01`).toFormat('LLLL yyyy')}</strong>
            <button type="button" aria-label="Next month" data-tip="Next month" onClick={() => setFocus(`${addMonths(month, 1)}-01`)}>
              <ChevronRight size={20} aria-hidden />
            </button>
          </div>
          <div className="date-grid">
            {WEEKDAYS.map((w) => <span key={w} aria-hidden>{w}</span>)}
            {monthDays(month).map((day, i) =>
              day ? (
                <button key={day} type="button" data-day={day} tabIndex={day === focus ? 0 : -1}
                  className={day === now ? 'today' : undefined} aria-pressed={day === value}
                  aria-label={at(day).toFormat('LLLL d, yyyy')} onClick={() => pick(day)}>
                  {Number(day.slice(8))}
                </button>
              ) : <span key={`blank-${i}`} />,
            )}
          </div>
          </div>
          {timed && (
            <div className="time-list" role="group" aria-label="Time">
              {timeOptional && (
                <button type="button" aria-pressed={!time} onClick={() => pickTime('')}>No time</button>
              )}
              {slots.map((slot) => (
                <button key={slot} type="button" data-time={slot} aria-pressed={slot === time} onClick={() => pickTime(slot)}>{clock(slot)}</button>
              ))}
            </div>
          )}
          <div className="date-foot">
            <button type="button" className="text-btn" onClick={() => pick('')}>Clear</button>
            <button type="button" className="text-btn" onClick={() => pick(now)}>Today</button>
            {timed && <button type="button" className="btn main" onClick={close}>Done</button>}
          </div>
        </div>
      )}
    </div>
  );
}
