'use client';

import { Calendar, Code2, Ellipsis, Mic, PenTool, Store, Trophy, Users, Wrench } from 'lucide-react';
import { useState } from 'react';
import type { EventRecord, EventType, Status } from '@/lib/domain/types';
import { DeadlineChip, OfficialPageButton, StatusMenu } from './chips';
import { dateRange, feeLabel, MODE_LABEL, TYPE_LABEL } from './labels';

const TYPE_ICON: Record<EventType, typeof Calendar> = {
  hackathon: Code2, designathon: PenTool, conference: Mic, expo: Store, workshop: Wrench, competition: Trophy, meetup: Users,
};

export const typeColor = (type: EventType | null) =>
  type ? `var(--type-${type})` : 'var(--text-muted)';

export function Cover({ event }: { event: EventRecord }) {
  const [broken, setBroken] = useState<string | null>(null);
  const Icon = event.type ? TYPE_ICON[event.type] : Calendar;
  if (event.imageUrl && broken !== event.imageUrl) {
    return (
      <div className="cover">
        {/* Any host can be pasted, so this is a plain img. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={event.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setBroken(event.imageUrl)} />
      </div>
    );
  }
  return (
    <div className="cover cover-fallback" style={{ '--t': typeColor(event.type) } as React.CSSProperties}>
      <Icon size={36} aria-hidden />
    </div>
  );
}

export function EventCard({
  event, userTz, now, onOpen, onEdit, onStatus, onDelete,
}: {
  event: EventRecord;
  userTz: string;
  now: Date;
  onOpen: (id: string) => void;
  onEdit: (id: string) => void;
  onStatus: (id: string, status: Status) => void;
  onDelete: (id: string) => void;
}) {
  const where = [event.organizer, event.mode === 'online' || !event.location ? event.mode && MODE_LABEL[event.mode] : event.location]
    .filter(Boolean)
    .join(' · ');
  const dates = dateRange(event);
  const fee = feeLabel(event);

  return (
    <article className="card">
      <Cover event={event} />
      <div className="card-body">
        <div className="row between caption muted">
          <span className="row gap-1">
            <i className="dot" style={{ background: typeColor(event.type) }} />
            {event.type ? TYPE_LABEL[event.type] : 'Event'}
          </span>
          <details className="menu above">
            <summary aria-label={`More actions for ${event.title}`}>
              <Ellipsis size={20} aria-hidden />
            </summary>
            <div className="menu-list">
              <button type="button" onClick={() => onEdit(event.id)}>Edit</button>
              {event.sourceUrl && (
                <button type="button" onClick={() => navigator.clipboard?.writeText(event.sourceUrl!)}>Copy link</button>
              )}
              <button type="button" className="danger-text" aria-label={`Delete ${event.title}`} onClick={() => onDelete(event.id)}>
                Delete
              </button>
            </div>
          </details>
        </div>
        <h3 className="title">
          {/* Stretched over the card, so a click anywhere opens the details. */}
          <button type="button" className="card-title" onClick={() => onOpen(event.id)}>{event.title}</button>
        </h3>
        {where && <div className="muted wrap-anywhere">{where}</div>}
        {dates && <div className="muted num">{dates}</div>}
        <div className="row card-deadline">
          <DeadlineChip event={event} userTz={userTz} now={now} size="lg" />
        </div>
        <div className="row wrap">
          {fee && <span className="chip tone-neutral">{fee}</span>}
          <span className="above"><StatusMenu value={event.status} onChange={(s) => onStatus(event.id, s)} /></span>
        </div>
        <div>
          <OfficialPageButton url={event.sourceUrl} onAddLink={() => onEdit(event.id)} />
        </div>
      </div>
    </article>
  );
}
