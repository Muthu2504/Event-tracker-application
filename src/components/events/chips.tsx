'use client';

import {
  AlarmClock, Award, Bookmark, Calendar, CalendarPlus, Check, CircleSlash, Clock, ExternalLink, Hourglass, Link2, Star, X,
} from 'lucide-react';
import { STATUSES, type EventRecord, type Status } from '@/lib/domain/types';
import { urgencyOf, type Tone } from '@/lib/domain/urgency';
import { STATUS_LABEL } from './labels';

const TONE_ICON: Record<Tone, typeof Calendar> = {
  neutral: Calendar, info: Clock, warning: Hourglass, danger: AlarmClock, closed: CircleSlash, none: CalendarPlus,
};
const STATUS_ICON: Record<Status, typeof Calendar> = {
  saved: Bookmark, interested: Star, registered: Check, skipped: X, attended: Award,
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

export function StatusMenu({ value, onChange }: { value: Status; onChange: (status: Status) => void }) {
  const Icon = STATUS_ICON[value];
  return (
    <span className={`chip status status-${value}`}>
      <Icon size={16} aria-hidden />
      <select aria-label="Status" value={value} onChange={(e) => onChange(e.target.value as Status)}>
        {STATUSES.map((s) => (
          <option key={s} value={s}>{STATUS_LABEL[s]}</option>
        ))}
      </select>
    </span>
  );
}

export function OfficialPageButton({
  url, onAddLink, variant = 'secondary',
}: {
  url: string | null;
  onAddLink: () => void;
  variant?: 'primary' | 'secondary';
}) {
  const size = variant === 'primary' ? '' : ' sm';
  if (!url) {
    return (
      <button type="button" className={`btn secondary${size} above`} onClick={onAddLink}>
        <Link2 size={16} aria-hidden /> Add link
      </button>
    );
  }
  return (
    <a className={`btn ${variant}${size} above`} href={url} target="_blank" rel="noopener noreferrer">
      Official page <ExternalLink size={16} aria-hidden />
    </a>
  );
}
