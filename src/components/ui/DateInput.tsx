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
const show = (value: string) => (at(value).isValid ? at(value).toFormat('LLL d, yyyy') : '');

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
  id, label, value, onChange, today, invalid, placeholder = 'e.g. 20 Mar 2027',
}: {
  id: string;
  label: string;
  /** 'yyyy-MM-dd', empty, or 'invalid' for text that could not be read. */
  value: string;
  onChange: (value: string) => void;
  today?: string;
  invalid?: boolean;
  placeholder?: string;
}) {
  const now = today ?? DateTime.now().toFormat('yyyy-MM-dd');
  const [text, setText] = useState(() => show(value));
  const [focus, setFocus] = useState<string | null>(null); // the day in focus while the calendar is open
  const [place, setPlace] = useState<{ top?: number; bottom?: number; left: number }>({ left: 0 });
  const root = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const open = focus !== null;

  // Follow a value changed from outside, such as "Clear all".
  const [seen, setSeen] = useState(value);
  if (value !== seen) {
    setSeen(value);
    if (value !== 'invalid' && value !== (parseDate(text) ?? '')) setText(show(value));
  }

  useEffect(() => {
    if (focus) popup.current?.querySelector<HTMLElement>(`[data-day="${focus}"]`)?.focus();
  }, [focus]);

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
    const height = 360;
    const below = field.bottom + 6;
    // Upward, it hangs from the field, whatever its own height turns out to be.
    const up = below + height > window.innerHeight && field.top > window.innerHeight - field.bottom;
    setPlace({
      ...(up ? { bottom: window.innerHeight - field.top + 6 } : { top: below }),
      left: Math.max(8, Math.min(field.left, window.innerWidth - 292)),
    });
    setFocus(at(value).isValid ? value : now);
  }

  function pick(day: string) {
    setText(show(day));
    onChange(day);
    setFocus(null);
    button.current?.focus();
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
    if (!step) return;
    e.preventDefault();
    setFocus(at(focus!).plus(step).toFormat('yyyy-MM-dd'));
  }

  const month = focus?.slice(0, 7) ?? '';

  return (
    <div className="date-input" ref={root}>
      <input id={id} type="text" className="input" value={text} placeholder={placeholder} autoComplete="off"
        aria-invalid={invalid}
        onChange={(e) => {
          setText(e.target.value);
          const next = parseDate(e.target.value) ?? (e.target.value.trim() ? 'invalid' : '');
          setSeen(next);
          onChange(next);
        }}
        onBlur={() => {
          const day = parseDate(text);
          if (day) setText(show(day));
        }} />
      <button ref={button} type="button" className="date-button" aria-label={`Open calendar for ${label}`} data-tip="Open calendar"
        aria-expanded={open} aria-haspopup="dialog" onClick={toggle}>
        <CalendarDays size={18} aria-hidden />
      </button>

      {focus && (
        <div ref={popup} className="date-popup" role="dialog" aria-label="Choose a date" style={place} onKeyDown={onKey}>
          <div className="date-head">
            <button type="button" aria-label="Previous month" data-tip="Previous month" onClick={() => setFocus(`${addMonths(month, -1)}-01`)}>
              <ChevronLeft size={18} aria-hidden />
            </button>
            <strong aria-live="polite">{at(`${month}-01`).toFormat('LLLL yyyy')}</strong>
            <button type="button" aria-label="Next month" data-tip="Next month" onClick={() => setFocus(`${addMonths(month, 1)}-01`)}>
              <ChevronRight size={18} aria-hidden />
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
          <div className="date-foot">
            <button type="button" className="link quiet" onClick={() => pick('')}>Clear</button>
            <button type="button" className="link" onClick={() => pick(now)}>Today</button>
          </div>
        </div>
      )}
    </div>
  );
}
