'use client';

import { AlarmClock, Calendar, CalendarPlus, CircleSlash, Clock, ExternalLink, Hourglass, Link2 } from 'lucide-react';
import { useId } from 'react';
import { type EventRecord, type Status } from '@/lib/domain/types';
import { urgencyOf, type Tone } from '@/lib/domain/urgency';
import { STATUS_LABEL } from './labels';

const TONE_ICON: Record<Tone, typeof Calendar> = {
  neutral: Calendar, info: Clock, warning: Hourglass, danger: AlarmClock, closed: CircleSlash, none: CalendarPlus,
};
export function DeadlineChip({
  event, userTz, now, size = 'sm',
}: {
  event: EventRecord;
  userTz: string;
  now: Date;
  size?: 'sm' | 'lg';
}) {
  const { tone, label, srLabel } = urgencyOf(event.registrationClose, event.timezone, userTz, now);
  const Icon = TONE_ICON[tone];
  return (
    <span className={`chip tone-${tone}${size === 'lg' ? ' large' : ''}`} role="img" aria-label={srLabel}>
      <Icon size={16} aria-hidden />
      {label}
    </span>
  );
}

/** Every choice in view, one tap each. Always four, so nothing moves on a change. */
export function StatusPicker({
  value, started, onChange,
}: {
  value: Status;
  started: boolean;
  onChange: (status: Status) => void;
}) {
  const name = useId();
  const options: Status[] = started || value === 'attended'
    ? [value === 'interested' ? 'interested' : 'saved', 'registered', 'attended', 'skipped']
    : ['saved', 'interested', 'registered', 'skipped'];
  return (
    <fieldset className="status-picker">
      <legend>Your status</legend>
      <div>
        {options.map((status) => (
          <label key={status} className={`status-${status}`}>
            <input type="radio" name={name} checked={value === status} onChange={() => onChange(status)} />
            <span>{STATUS_LABEL[status]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function OfficialPageButton({
  url, onAddLink,
}: {
  url: string | null;
  onAddLink: () => void;
}) {
  if (!url) {
    return (
      <button type="button" className="btn secondary" onClick={onAddLink}>
        <Link2 size={16} aria-hidden /> Add link
      </button>
    );
  }
  return (
    <a className="btn primary" href={url} target="_blank" rel="noopener noreferrer">
      Official page <ExternalLink size={16} aria-hidden />
    </a>
  );
}
