'use client';

import { AlarmClock, Calendar, CalendarPlus, CircleSlash, Clock, ExternalLink, Hourglass, Link2 } from 'lucide-react';
import { type EventRecord } from '@/lib/domain/types';
import { urgencyOf, type Tone } from '@/lib/domain/urgency';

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

export function OfficialPageButton({
  url, onAddLink, main = false,
}: {
  url: string | null;
  onAddLink: () => void;
  main?: boolean;
}) {
  if (!url) {
    return (
      <button type="button" className="btn secondary" onClick={onAddLink}>
        <Link2 size={16} aria-hidden /> Add link
      </button>
    );
  }
  return (
    <a className={`btn ${main ? 'primary' : 'secondary'}`} href={url} target="_blank" rel="noopener noreferrer">
      Official page <ExternalLink size={16} aria-hidden />
    </a>
  );
}
