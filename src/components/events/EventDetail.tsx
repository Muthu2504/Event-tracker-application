'use client';

import { Check, Ellipsis } from 'lucide-react';
import { DateTime } from 'luxon';
import { useEffect, useState } from 'react';
import { toInstant } from '@/lib/domain/dates';
import { REMINDER_KINDS, type EventRecord, type ReminderKind, type Status } from '@/lib/domain/types';
import { urgencyOf } from '@/lib/domain/urgency';
import type { ReminderRow } from '@/lib/server/store';
import { Dialog } from '@/components/ui/Dialog';
import { DeadlineChip, OfficialPageButton } from './chips';
import { dateRange, feeLabel, formatLocal, isGoing, KIND_LABEL, MODE_LABEL, TYPE_LABEL } from './labels';

const MILESTONES = [
  ['registrationOpen', 'Registration opens', 'start'],
  ['registrationClose', 'Registration closes', 'end'],
  ['submissionDeadline', 'Submission deadline', 'end'],
  ['resultDate', 'Results', 'end'],
  ['eventStart', 'Event starts', 'start'],
  ['eventEnd', 'Event ends', 'end'],
] as const;

const KIND_FIELD: Record<ReminderKind, 'registrationClose' | 'submissionDeadline' | 'eventStart'> = {
  registration: 'registrationClose', submission: 'submissionDeadline', event_start: 'eventStart',
};

const STATE_LABEL = { scheduled: 'Scheduled', sending: 'Sending', sent: 'Sent', missed: "Didn't send", cancelled: '' };

export interface Draft { notes: string; tags: string }

/** After a section has opened (and the last one closed), scroll just enough to show it. */
function reveal(e: React.MouseEvent<HTMLElement>) {
  const section = e.currentTarget.parentElement as HTMLDetailsElement;
  if (section.open) return; // this click is closing it
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  setTimeout(() => section.scrollIntoView?.({ block: 'nearest', behavior: calm ? 'auto' : 'smooth' }), 270);
}

export function EventDetail({
  event, userTz, now, wide, onClose, onEdit, onStatus, onDelete, onCopy, onReminder, onSaveNotes, loadReminders,
  draft, onDraft, footer,
}: {
  event: EventRecord;
  userTz: string;
  now: Date;
  /** Beside the list on wide screens; a full screen dialog otherwise. */
  wide: boolean;
  onClose: () => void;
  onEdit: (id: string) => void;
  onStatus: (id: string, status: Status) => void;
  onDelete: (id: string) => void;
  onCopy: (url: string) => void;
  onReminder: (id: string, kind: ReminderKind, on: boolean) => void;
  onSaveNotes: (draft: Draft) => void;
  loadReminders: (id: string) => Promise<ReminderRow[]>;
  draft?: Draft;
  onDraft: (draft: Draft) => void;
  footer: React.ReactNode;
}) {
  const [reminders, setReminders] = useState<ReminderRow[]>([]);
  const { notes, tags } = draft ?? { notes: event.notes ?? '', tags: event.tags.join(', ') };
  const [expanded, setExpanded] = useState(false);
  const [broken, setBroken] = useState<string | null>(null);

  // Reload whenever the event changes, since that replans its reminders.
  useEffect(() => {
    let current = true;
    loadReminders(event.id).then((rows) => current && setReminders(rows), () => {});
    return () => { current = false; };
  }, [event, loadReminders]);

  const timeline = MILESTONES.flatMap(([key, label, edge]) => {
    const value = event[key];
    return value ? [{ label, value, at: toInstant(value, event.timezone, edge) }] : [];
  }).sort((a, b) => a.at.getTime() - b.at.getTime());

  // Each fact appears once: mode and place are in the line under the title.
  const facts: [string, string | null][] = [
    ['Event dates', dateRange(event)],
    ['Fee', feeLabel(event)],
    ['Location', event.mode === 'online' ? event.location : null],
    ['Timezone', timeline.length && event.timezone !== userTz ? event.timezone : null],
  ];
  const place = event.mode === 'online'
    ? ['Online', event.country].filter(Boolean).join(', ')
    : [
        [event.location, event.country && !event.location?.includes(event.country) ? event.country : null].filter(Boolean).join(', '),
        event.mode === 'hybrid' || !event.location ? event.mode && MODE_LABEL[event.mode] : null,
      ].filter(Boolean).join(' · ');
  const subtitle = [
    `${event.type ? TYPE_LABEL[event.type] : 'Event'}${event.organizer ? ` by ${event.organizer}` : ''}`,
    place,
    event.status === 'interested' ? 'Interested' : null,
  ].filter(Boolean).join(' · ');
  const key = event.registrationClose ?? event.eventStart;
  const started = !!event.eventStart && toInstant(event.eventStart, event.timezone, 'start') <= now;
  const due = event.submissionDeadline;
  const submissionAhead = !!due && toInstant(due, event.timezone, 'end') > now;
  // Once there is nothing left to chase, the box states where you stand instead of the deadline.
  const standing = {
    registered: ['Registered', submissionAhead ? `Submission due ${formatLocal(due)}` : 'Registration reminders are off'],
    attended: ['Attended', 'Reminders are off'],
    skipped: ['Skipped', 'No reminders will be sent'],
  }[event.status as 'registered'];
  const tone = isGoing(event.status)
    ? 'done'
    : standing ? 'none' : urgencyOf(event.registrationClose, event.timezone, userTz, now).tone;
  const setStatus = (status: Status) => onStatus(event.id, status);
  const description = event.description;
  const long = !!description && (description.length > 300 || description.split('\n').length > 6);
  const kinds = REMINDER_KINDS.filter((kind) => event[KIND_FIELD[kind]]);
  const formatAt = (d: Date) => DateTime.fromJSDate(d, { zone: userTz }).setLocale('en-US').toFormat('LLL d, h:mm a');

  /** Runs a menu item and closes the menu. */
  const pick = (run: () => void) => (e: React.MouseEvent) => {
    const menu = e.currentTarget.closest('details')!;
    menu.querySelector('summary')!.focus(); // so focus has somewhere to return to
    menu.open = false;
    run();
  };

  const body = (
    <div className="detail">
      <div className="detail-head">
        <div className="wrap-anywhere">
          {wide && <h2 className="h2">{event.title}</h2>}
          <p className="muted">{subtitle}</p>
        </div>
        <details className="menu">
          <summary aria-label="More actions"><Ellipsis size={20} aria-hidden /></summary>
          <div className="menu-list">
            <button type="button" onClick={pick(() => onEdit(event.id))}>Edit</button>
            {event.sourceUrl && <button type="button" onClick={pick(() => onCopy(event.sourceUrl!))}>Copy link</button>}
            {event.status === 'saved' && !started && (
              <button type="button" onClick={pick(() => setStatus('interested'))}>Mark interested</button>
            )}
            {started && event.status !== 'attended' && (
              <button type="button" onClick={pick(() => setStatus('attended'))}>Mark attended</button>
            )}
            {event.status !== 'skipped' && (
              <button type="button" onClick={pick(() => setStatus('skipped'))}>Skip this event</button>
            )}
            {event.status !== 'saved' && event.status !== 'registered' && (
              <button type="button" onClick={pick(() => setStatus('saved'))}>Back to saved</button>
            )}
            <button type="button" className="danger-text" aria-label={`Delete ${event.title}`}
              onClick={pick(() => onDelete(event.id))}>
              Delete
            </button>
          </div>
        </details>
      </div>

      {event.imageUrl && broken !== event.imageUrl && (
        // Any host can be pasted, so this is a plain img.
        // eslint-disable-next-line @next/next/no-img-element
        <img className="detail-image" src={event.imageUrl} alt="" referrerPolicy="no-referrer"
          onError={() => setBroken(event.imageUrl)} />
      )}

      {/* Two lines in every status, so changing it moves nothing. */}
      <div className={`callout-date tone-${tone}`}>
        {standing ? (
          <>
            <div className="callout-top">
              <b>{isGoing(event.status) && <Check size={20} aria-hidden />}{standing[0]}</b>
              {event.status === 'registered' && (
                <button type="button" className="link quiet" aria-label="Undo registration" onClick={() => setStatus('saved')}>
                  Undo
                </button>
              )}
            </div>
            <span className="muted">{standing[1]}</span>
          </>
        ) : (
          <>
            <div className="callout-top">
              <span className="muted">
                {event.registrationClose ? 'Registration closes' : event.eventStart ? 'Event starts' : 'Deadline'}
              </span>
              {event.registrationClose && <DeadlineChip event={event} userTz={userTz} now={now} />}
            </div>
            {key ? <b>{formatLocal(key)}</b> : (
              <button type="button" className="link" onClick={() => onEdit(event.id)}>Add a deadline</button>
            )}
          </>
        )}
      </div>

      <div className="detail-actions">
        {!isGoing(event.status) && (
          <button type="button" className="btn primary" onClick={() => setStatus('registered')}>Mark registered</button>
        )}
        {/* One main button: once there is nothing to register, it is the official page. */}
        <OfficialPageButton url={event.sourceUrl} onAddLink={() => onEdit(event.id)} main={isGoing(event.status)} />
      </div>

      <dl className="facts">
        {facts.filter(([, v]) => v).map(([name, value]) => (
          <div key={name} className="fact">
            <dt>{name}</dt>
            <dd className="wrap-anywhere">{value}</dd>
          </div>
        ))}
      </dl>

      {description && (
        <section>
          <p className={`about${long && !expanded ? ' clamped' : ''}`}>{description}</p>
          {long && (
            <button type="button" className="link" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
              {expanded ? 'Show less' : 'Read more'}
            </button>
          )}
        </section>
      )}

      <div className="more">
        <details name="event-section">
          <summary onClick={reveal}>Timeline</summary>
          {timeline.length === 0 ? (
            <p className="muted">No dates yet.</p>
          ) : (
            <ol className="timeline" aria-label="Timeline">
              {timeline.map((step) => {
                const done = step.at <= now;
                return (
                  <li key={step.label} className={done ? 'done' : ''}>
                    <strong>{step.label}</strong>
                    <span className="caption muted num">
                      {formatLocal(step.value)}
                      {done && <> <Check size={12} aria-label="passed" /></>}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </details>

        <details name="event-section">
          <summary onClick={reveal}>Reminders</summary>
          {kinds.length === 0 && <p className="muted">Add a deadline or start date to get reminders.</p>}
          {kinds.map((kind) => {
            const rows = reminders.filter((r) => r.kind === kind && r.state !== 'cancelled');
            return (
              <div key={kind} className="reminder">
                <label className="check">
                  <input type="checkbox" checked={!event.disabledReminders.includes(kind)}
                    onChange={(e) => onReminder(event.id, kind, e.target.checked)} />
                  {KIND_LABEL[kind]} reminders
                </label>
                <ul className="caption muted num">
                  {rows.map((r) => <li key={r.id}>{formatAt(r.remindAt)} · {STATE_LABEL[r.state]}</li>)}
                  {rows.length === 0 && <li>Nothing scheduled for this status and date.</li>}
                </ul>
              </div>
            );
          })}
        </details>

        <details name="event-section" open={!!draft || !!event.notes || event.tags.length > 0}>
          <summary onClick={reveal}>Notes and tags</summary>
          <div className="form">
            <div className="field">
              <label htmlFor="detail-notes">Notes</label>
              <textarea id="detail-notes" className="input" rows={4} value={notes}
                onChange={(e) => onDraft({ notes: e.target.value, tags })} />
            </div>
            <div className="field">
              <label htmlFor="detail-tags">Tags, separated by commas</label>
              <input id="detail-tags" className="input" value={tags} onChange={(e) => onDraft({ notes, tags: e.target.value })} />
            </div>
            <div className="row wrap">
              <button type="button" className="btn secondary" onClick={() => onSaveNotes({ notes, tags })}>
                Save notes and tags
              </button>
              {draft && <span className="caption muted">Not saved yet</span>}
            </div>
          </div>
        </details>
      </div>
    </div>
  );

  return wide ? (
    <aside className="side-detail" aria-label="Event details">{body}</aside>
  ) : (
    <Dialog title={event.title} variant="panel" onClose={onClose} footer={footer}>{body}</Dialog>
  );
}
