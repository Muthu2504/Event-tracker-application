'use client';

import { ArrowUpRight, Check, Link2, X } from 'lucide-react';
import { DateTime } from 'luxon';
import { urgencyOf } from '@/lib/domain/urgency';
import { keyDate } from '@/lib/domain/calendar';
import type { EventRecord } from '@/lib/domain/types';
import { DeadlineChip } from './chips';
import { isGoing, MODE_LABEL, STATUS_LABEL, TYPE_LABEL } from './labels';

export const whereOf = (e: EventRecord) =>
  e.mode === 'online' || !e.location ? e.mode && MODE_LABEL[e.mode] : e.location;

export function EventRow({
  event, userTz, now, selected, onOpen, onEdit,
}: {
  event: EventRecord;
  userTz: string;
  now: Date;
  selected: boolean;
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
}) {
  const key = keyDate(event, now);
  const date = key ? DateTime.fromISO(key.slice(0, 10)).setLocale('en-US') : null;
  const done = ['registered', 'attended', 'skipped'].includes(event.status);
  const where = whereOf(event);
  // Far-off deadlines need no words: the date tile already shows the day.
  const far = urgencyOf(event.registrationClose, event.timezone, userTz, now).tone === 'neutral';

  return (
    <li className={`item${selected ? ' selected' : ''}`}>
      <span className="day" aria-hidden={!date}>
        <small>{date ? date.toFormat('LLL') : ''}</small>
        <b>{date ? date.day : '–'}</b>
      </span>
      <span className="item-text">
        {/* Stretched over the row, so a click anywhere opens the details. */}
        <button type="button" className="item-title" aria-current={selected || undefined} onClick={() => onOpen(event.id)}>
          {event.title}
        </button>
        <span className="item-meta">{[event.type ? TYPE_LABEL[event.type] : 'Event', where].filter(Boolean).join(' · ')}</span>
      </span>
      <span className="item-due">
        {done ? (
          // A mark here; the word only where there is no details panel beside the list.
          <span className={`due status-${event.status}`} role="img" aria-label={STATUS_LABEL[event.status]} title={STATUS_LABEL[event.status]}>
            {isGoing(event.status) ? <Check size={14} aria-hidden /> : <X size={14} aria-hidden />}
            <span className="due-word">{STATUS_LABEL[event.status]}</span>
          </span>
        ) : (
          event.registrationClose && !far && <DeadlineChip event={event} userTz={userTz} now={now} />
        )}
      </span>
      {event.sourceUrl ? (
        <a className="item-link" href={event.sourceUrl} target="_blank" rel="noopener noreferrer"
          aria-label={`Official page: ${event.title}`} title="Open official page">
          <ArrowUpRight size={18} aria-hidden />
        </a>
      ) : (
        <button type="button" className="item-link" aria-label={`Add link: ${event.title}`} title="Add link"
          onClick={() => onEdit(event.id)}>
          <Link2 size={16} aria-hidden />
        </button>
      )}
    </li>
  );
}
