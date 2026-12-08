'use client';

import { AlarmClock, Calendar, CalendarPlus, CircleSlash, Clock, ExternalLink, Hourglass } from 'lucide-react';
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
  const { tone, short, srLabel } = urgencyOf(event.registrationClose, event.timezone, userTz, now);
  const Icon = TONE_ICON[tone];
  return (
    <span className={`chip tone-${tone}${size === 'lg' ? ' large' : ''}`} role="img" aria-label={srLabel}>
      <Icon size={16} aria-hidden />
      {short}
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
  // Always in view, so you know where it will be; the line below says why it is off.
  if (!url) {
    return (
      <>
        <button type="button" className="btn secondary" aria-disabled="true">
          Official page <ExternalLink size={16} aria-hidden />
        </button>
        <p className="no-link">
          No link yet. <button type="button" className="link" onClick={onAddLink}>Add link</button>
        </p>
      </>
    );
  }
  return (
    <a className={`btn ${main ? 'primary' : 'secondary'}`} href={url} target="_blank" rel="noopener noreferrer">
      Official page <ExternalLink size={16} aria-hidden />
    </a>
  );
}
